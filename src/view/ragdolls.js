// Dead bodies. A few nearby ones are full Rapier ragdolls (pooled, created once); the rest
// use a cheap tumble. Both start from the exact pose and velocity of the live character.
import RAPIER from '@dimforge/rapier3d-compat'
import { COARSE_POINTER, RAGDOLL, SIM, WORLD } from '../config.js'
import { BASES, BOARD_SEG, FENCES, worldX, worldZ } from '../sim/layout.js'
import { levelOf, SLOTS } from '../sim/base.js'
import { axisAngle, mul, nlerp, transform } from '../core/quat.js'
import { clamp, damp } from '../core/math.js'
import { DIM, PART, PARTS, STRIDE } from './characters.js'

const N = PARTS * STRIDE
const G_WORLD = 1 << 10
const G_LIVE = 1 << 11
const groups = (member, filter) => ((member << 16) | filter) >>> 0
const STEP = 1 / 60
const SHAPES = [
  [DIM.torsoW / 2, DIM.torsoH / 2, DIM.torsoD / 2, 9],
  [DIM.head / 2, DIM.head / 2, DIM.head / 2, 4],
  [0.13, DIM.upper / 2, 0.14, 1.6], [0.13, DIM.fore / 2, 0.14, 1.4],
  [0.13, DIM.upper / 2, 0.14, 1.6], [0.13, DIM.fore / 2, 0.14, 1.4],
  [0.155, DIM.thigh / 2, 0.165, 2.6], [0.155, DIM.shin / 2, 0.17, 2.2],
  [0.155, DIM.thigh / 2, 0.165, 2.6], [0.155, DIM.shin / 2, 0.17, 2.2],
]

// Sockets, parents first: [parent, child, anchor on the parent, anchor on the child].
const HALF_T = DIM.torsoH / 2
const SOCKETS = [
  [PART.TORSO, PART.HEAD, [0, HALF_T + DIM.neck, 0], [0, -DIM.head / 2, 0]],
  ...[[1, PART.UA_L, PART.TH_L], [-1, PART.UA_R, PART.TH_R]].flatMap(([k, ua, th]) => [
    [PART.TORSO, ua, [k * DIM.shoulderX, DIM.shoulderY, 0], [0, DIM.upper / 2, 0]],
    [ua, ua + 1, [0, -DIM.upper / 2, 0], [0, DIM.fore / 2, 0]],
    [PART.TORSO, th, [k * DIM.hipX, -HALF_T, 0], [0, DIM.thigh / 2, 0]],
    [th, th + 1, [0, -DIM.thigh / 2, 0], [0, DIM.shin / 2, 0]],
  ]),
]
const SLACK = 0.05 // m a socket may open before the limb is put back
const pa3 = new Float32Array(3)
const pb3 = new Float32Array(3)

class Doll {
  constructor(world, index) {
    this.world = world
    this.owner = null
    this.bodies = SHAPES.map(([hx, hy, hz, mass], i) => {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(index * 3, -40, i).setLinearDamping(0.12).setAngularDamping(i === PART.HEAD ? 4 : 2.2).setCanSleep(true).setCcdEnabled(i < 2))
      const r = 0.05
      world.createCollider(
        RAPIER.ColliderDesc.roundCuboid(hx - r, hy - r, hz - r, r).setMass(mass).setFriction(0.75).setRestitution(0.18)
          .setCollisionGroups(groups(1 << index, 0xffff & ~(1 << index))),
        b,
      )
      return b
    })
    const v = (x, y, z) => ({ x, y, z })
    const ball = (a, b, pa, pb) => world.createImpulseJoint(RAPIER.JointData.spherical(pa, pb), this.bodies[a], this.bodies[b], false)
    const hinge = (a, b, pa, pb, lo, hi) => {
      const d = RAPIER.JointData.revolute(pa, pb, v(1, 0, 0))
      d.limitsEnabled = true
      d.limits = [lo, hi]
      world.createImpulseJoint(d, this.bodies[a], this.bodies[b], false)
    }
    const T = DIM.torsoH / 2
    ball(PART.TORSO, PART.HEAD, v(0, T + DIM.neck, 0), v(0, -DIM.head / 2, 0))
    for (const [s, ua, th] of [[1, PART.UA_L, PART.TH_L], [-1, PART.UA_R, PART.TH_R]]) {
      ball(PART.TORSO, ua, v(s * DIM.shoulderX, DIM.shoulderY, 0), v(0, DIM.upper / 2, 0))
      hinge(ua, ua + 1, v(0, -DIM.upper / 2, 0), v(0, DIM.fore / 2, 0), -2.3, 0.05)
      ball(PART.TORSO, th, v(s * DIM.hipX, -T, 0), v(0, DIM.thigh / 2, 0))
      hinge(th, th + 1, v(0, -DIM.thigh / 2, 0), v(0, DIM.shin / 2, 0), -0.05, 2.3)
    }
    this.setEnabled(false)
  }
  setEnabled(on) {
    for (const b of this.bodies) b.setEnabled(on)
  }
}

class Corpse {
  constructor() {
    this.active = false
    this.now = new Float32Array(N)
    this.prev = new Float32Array(N)
    this.out = new Float32Array(N)
  }
}

const asleep = (b) => b.isSleeping()
const V = { x: 0, y: 0, z: 0 }
const Q = { x: 0, y: 0, z: 0, w: 1 }
const vec = (x, y, z) => ((V.x = x), (V.y = y), (V.z = z), V)
const q1 = new Float32Array(4)
const zero = new Float32Array(3)

export class Ragdolls {
  static async load() {
    await RAPIER.init()
  }

  constructor(sim, maxDolls) {
    this.sim = sim
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 })
    this.world.timestep = STEP
    this.world.integrationParameters.numSolverIterations = COARSE_POINTER ? 4 : 6
    this.acc = 0
    this.alpha = 0
    this.limit = maxDolls
    this.onThud = null // (x, y, z, strength)
    this.buildWorld()
    this.dolls = Array.from({ length: 8 }, (_, i) => new Doll(this.world, i))
    this.corpses = Array.from({ length: RAGDOLL.maxCorpses }, () => new Corpse())
    // Live characters push bodies around with one capsule each.
    this.live = Array.from({ length: SIM.maxFighters }, () => {
      const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0))
      this.world.createCollider(RAPIER.ColliderDesc.capsule(0.45, 0.36).setFriction(0.2).setCollisionGroups(groups(G_LIVE, 0xff)), b)
      b.setEnabled(false)
      return b
    })
    this.liveOn = new Uint8Array(SIM.maxFighters)
    this.world.step()
  }

  buildWorld() {
    const g = groups(G_WORLD, 0xff)
    const add = (d, x, y, z, yaw = 0) => this.world.createCollider(d.setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(0.9).setCollisionGroups(g))
    add(RAPIER.ColliderDesc.cuboid(120, 1, 120), 0, -1, 0)
    this.gates = []
    this.machines = [] // [base][slot]
    this.walls = [] // [base] = its fence colliders, as high as its level builds them
    this.wallLevel = BASES.map(() => 0)
    for (const b of BASES) {
      const wall = (s, h, t) => {
        const ax = worldX(b, s[0], s[1])
        const az = worldZ(b, s[0], s[1])
        const bx = worldX(b, s[2], s[3])
        const bz = worldZ(b, s[2], s[3])
        const len = Math.hypot(bx - ax, bz - az)
        return add(RAPIER.ColliderDesc.cuboid(len / 2, h / 2, t), (ax + bx) / 2, h / 2, (az + bz) / 2, -Math.atan2(bz - az, bx - ax))
      }
      this.walls.push(FENCES.map((s) => wall(s, WORLD.fenceHeight, 0.12)))
      wall(BOARD_SEG, 3.4, 0.25)
      const gate = wall([-WORLD.gateHalf, WORLD.halfD, WORLD.gateHalf, WORLD.halfD], 1.8, 0.1)
      gate.setEnabled(false)
      this.gates.push(gate)
      this.machines.push(WORLD.machines.slice(0, SLOTS).map(({ u, v }) => {
        const m = add(RAPIER.ColliderDesc.cylinder(2, WORLD.machine.r - 0.1), worldX(b, u, v), 2, worldZ(b, u, v))
        m.setEnabled(false)
        return m
      }))
      add(RAPIER.ColliderDesc.cuboid(0.85, 0.6, 0.6), worldX(b, WORLD.chest.u, WORLD.chest.v), 0.6, worldZ(b, WORLD.chest.u, WORLD.chest.v), b.yaw + Math.PI)
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const r = WORLD.radius + 2.5
      add(RAPIER.ColliderDesc.cuboid(11, 5, 1), Math.sin(a) * r, 5, Math.cos(a) * r, a)
    }
  }

  // Takes over a character that just died. `parts` holds its current part transforms.
  add(f, parts, o, dx, dz, power, near) {
    let c = this.corpses.find((q) => !q.active)
    if (!c) c = this.oldest(this.corpses)
    this.release(c)
    c.active = true
    c.t = 0
    c.look = f.look
    c.team = f.team
    c.weapon = f.weapon
    c.kit = f.stats // its type, mutation and build; the body itself is simulated at normal size
    c.wx = f.wx || 0
    c.still = 0
    c.calm = 0 // s its torso has lain still
    c.thud = 0
    c.doll = null
    c.now.set(parts.subarray(o, o + N))
    c.prev.set(c.now)
    c.out.set(c.now)
    c.x = f.x
    c.z = f.z
    const speed = clamp(power, 2.5, 13)
    const vx = f.vx * 0.6 + dx * speed
    const vz = f.vz * 0.6 + dz * speed
    const vy = 2.2 + speed * 0.32
    if (near && this.limit > 0) c.doll = this.takeDoll()
    if (c.doll) {
      c.doll.owner = c
      c.doll.setEnabled(true)
      const spin = (Math.random() - 0.5) * 5
      for (let i = 0; i < PARTS; i++) {
        const b = c.doll.bodies[i]
        const p = i * STRIDE
        b.setTranslation(vec(c.now[p], Math.max(c.now[p + 1], 0.16), c.now[p + 2]), true)
        Q.x = c.now[p + 3]
        Q.y = c.now[p + 4]
        Q.z = c.now[p + 5]
        Q.w = c.now[p + 6]
        b.setRotation(Q, true)
        const lift = clamp(c.now[p + 1] / 1.3, 0.25, 1.35) // the top is thrown hardest: the body folds over
        b.setLinvel(vec(vx * lift, vy * (0.6 + 0.4 * lift), vz * lift), true)
        b.setAngvel(vec(dz * speed * 0.45, spin, -dx * speed * 0.45), true)
      }
    } else {
      // Cheap tumble: the frozen pose turns over its own centre while it flies.
      c.vx = vx * 0.75
      c.vy = vy
      c.vz = vz * 0.75
      const l = Math.hypot(dx, dz) || 1
      c.ax = dz / l
      c.az = -dx / l
      c.angle = 0
      c.px = c.now[0]
      c.py = c.now[1]
      c.pz = c.now[2]
      c.base = c.prev
      c.lying = c.now[1] < 0.6
    }
    return c
  }

  takeDoll() {
    let used = 0
    let free = null
    for (const d of this.dolls) {
      if (d.owner) used++
      else free ??= d
    }
    if (used < this.limit && free) return free
    // Recycle the oldest ragdoll: its body freezes where it lies and fades early.
    let old = null
    for (const d of this.dolls) if (d.owner && (!old || d.owner.t > old.owner.t)) old = d
    if (!old || old.owner.t < 0.7) return null
    const c = old.owner
    this.freeze(c)
    c.t = Math.max(c.t, RAGDOLL.life - 0.2)
    return old
  }
  freeze(c) {
    if (!c.doll) return
    c.doll.setEnabled(false)
    c.doll.owner = null
    c.doll = null
    c.frozen = true
    c.prev.set(c.now)
    c.base = null
  }
  oldest(list) {
    let o = list[0]
    for (const c of list) if (c.t > o.t) o = c
    return o
  }
  release(c) {
    if (c.doll) {
      c.doll.setEnabled(false)
      c.doll.owner = null
      c.doll = null
    }
    c.active = false
    c.frozen = false
    c.base = null
  }

  setLimit(n) {
    this.limit = n
  }

  // Knock bodies about: swings, kicks and landings nearby.
  impulse(x, z, r, dx, dz, power) {
    for (const d of this.dolls) {
      const c = d.owner
      if (!c) continue
      const ox = c.now[0] - x
      const oz = c.now[2] - z
      const l = Math.hypot(ox, oz)
      if (l > r || ox * dx + oz * dz < -0.2) continue
      c.still = 0
      c.t = Math.min(c.t, RAGDOLL.life - 2)
      for (let i = 0; i < PARTS; i++) {
        const b = d.bodies[i]
        const v = b.linvel()
        const k = i < 2 ? 1 : 0.7
        b.setLinvel(vec(v.x + dx * power * k, v.y + power * 0.42 * k, v.z + dz * power * k), true)
      }
    }
  }

  update(dt) {
    let any = false
    for (const d of this.dolls) if (d.owner) any = true
    if (any) {
      this.acc = Math.min(this.acc + dt, STEP * 4)
      while (this.acc >= STEP) {
        this.acc -= STEP
        this.step()
      }
      this.alpha = this.acc / STEP
    }
    for (const c of this.corpses) {
      if (!c.active) continue
      c.t += dt
      if (c.t > RAGDOLL.life + RAGDOLL.fade) {
        this.release(c)
        continue
      }
      if (c.doll) {
        for (let p = 0; p < N; p += STRIDE) {
          for (let k = 0; k < 3; k++) c.out[p + k] = c.prev[p + k] + (c.now[p + k] - c.prev[p + k]) * this.alpha
          nlerp(c.out, p + 3, c.prev, p + 3, c.now, p + 3, this.alpha)
        }
      } else if (c.base) this.tumble(c, dt)
      else c.out.set(c.now)
      c.fade = clamp((RAGDOLL.life + RAGDOLL.fade - c.t) / RAGDOLL.fade, 0, 1)
    }
  }

  tumble(c, dt) {
    if (c.vy !== 0 || c.py > 0.3) {
      c.vy -= 22 * dt
      c.py += c.vy * dt
      if (c.py < 0.24) {
        if (c.vy < -3) this.onThud?.(c.px, 0.2, c.pz, 0.5)
        c.vy = c.vy < -4 ? -c.vy * 0.28 : 0
        c.py = 0.24
      }
    }
    const drag = damp(c.py < 0.3 ? 6 : 0.4, dt)
    c.vx -= c.vx * drag
    c.vz -= c.vz * drag
    c.px += c.vx * dt
    c.pz += c.vz * dt
    const want = c.lying ? 0 : 1.5
    c.angle += (want - c.angle) * damp(7, dt)
    axisAngle(q1, 0, c.ax, 0, c.az, c.angle)
    V.x = c.px
    zero[0] = c.px
    zero[1] = c.py
    zero[2] = c.pz
    for (let p = 0; p < N; p += STRIDE) {
      transform(c.out, p, zero, 0, q1, 0, c.base[p] - c.base[0], c.base[p + 1] - c.base[1], c.base[p + 2] - c.base[2])
      if (c.out[p + 1] < 0.14) c.out[p + 1] = 0.14
      mul(c.out, p + 3, q1, 0, c.base, p + 3)
    }
    c.now.set(c.out)
  }

  step() {
    const { sim } = this
    // Gates only become solid for bodies once shut and clear, so nothing is squeezed.
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i]
      const on = sim.gates[i].latched && !sim.gates[i].want
      if (on !== g.isEnabled()) g.setEnabled(on)
      this.machines[i].forEach((m, s) => sim.machines[i][s].solid !== m.isEnabled() && m.setEnabled(sim.machines[i][s].solid))
      if (this.wallLevel[i] === sim.teams[i].level) continue
      this.wallLevel[i] = sim.teams[i].level
      const h = levelOf(sim.teams[i]).wall / 2
      for (const w of this.walls[i]) {
        w.setHalfExtents({ ...w.halfExtents(), y: h })
        w.setTranslation({ ...w.translation(), y: h })
      }
    }
    for (let i = 0; i < this.live.length; i++) {
      const f = sim.fighters[i]
      let on = 0
      if (f.standing) for (const d of this.dolls) if (d.owner && d.owner.t > 0.25 && Math.abs(d.owner.now[0] - f.x) < 4 && Math.abs(d.owner.now[2] - f.z) < 4) on = 1
      const b = this.live[i]
      if (on && !this.liveOn[i]) {
        b.setEnabled(true)
        b.setTranslation(vec(f.x, f.y + 0.85, f.z), true)
      } else if (!on && this.liveOn[i]) b.setEnabled(false)
      this.liveOn[i] = on
      if (on) b.setNextKinematicTranslation(vec(f.x, f.y + 0.85, f.z))
    }
    this.world.step()
    for (const d of this.dolls) {
      const c = d.owner
      if (!c) continue
      c.prev.set(c.now)
      if (c.still > 0.9 && d.bodies.every(asleep)) continue // at rest: nothing to read back
      let energy = 0
      for (let i = 0; i < PARTS; i++) {
        const b = d.bodies[i]
        const v = b.linvel()
        const s = Math.hypot(v.x, v.y, v.z)
        // Hard limits: a body can never explode, whatever hit it.
        if (s > RAGDOLL.maxSpeed) b.setLinvel(vec((v.x / s) * RAGDOLL.maxSpeed, (v.y / s) * RAGDOLL.maxSpeed, (v.z / s) * RAGDOLL.maxSpeed), true)
        const w = b.angvel()
        const ws = Math.hypot(w.x, w.y, w.z)
        if (ws > RAGDOLL.maxSpin) b.setAngvel(vec((w.x / ws) * RAGDOLL.maxSpin, (w.y / ws) * RAGDOLL.maxSpin, (w.z / ws) * RAGDOLL.maxSpin), true)
        energy += s + ws * 0.1
        const t = b.translation()
        if (t.y < 0.1) {
          // A very fast landing can dip into the ground for a tick: lift it straight out.
          t.y = 0.12
          b.setTranslation(vec(t.x, 0.12, t.z), true)
          if (v.y < 0) b.setLinvel(vec(v.x * 0.8, 0, v.z * 0.8), true)
        }
        const p = i * STRIDE
        const r = b.rotation()
        c.now[p] = t.x
        c.now[p + 1] = t.y
        c.now[p + 2] = t.z
        c.now[p + 3] = r.x
        c.now[p + 4] = r.y
        c.now[p + 5] = r.z
        c.now[p + 6] = r.w
      }
      this.reconnect(d, c.now)
      const vy = d.bodies[0].linvel().y
      if (c.thud < -2.5 && vy > c.thud + 2 && c.now[1] < 0.8) this.onThud?.(c.now[0], 0.2, c.now[2], clamp(-c.thud / 9, 0.3, 1))
      c.thud = vy
      // Damp out the last jitter, then let it sleep. An elbow can bounce on its joint limit for good, so
      // a torso that has lain still for a while is enough.
      const tv = d.bodies[PART.TORSO].linvel()
      c.calm = Math.hypot(tv.x, tv.y, tv.z) < 0.3 ? c.calm + STEP : 0
      if (energy < 2.2 || c.calm > 0.5) {
        c.still += STEP
        if (c.still > 0.35)
          for (const b of d.bodies) {
            const v = b.linvel()
            const w = b.angvel()
            b.setLinvel(vec(v.x * 0.8, v.y, v.z * 0.8), false)
            b.setAngvel(vec(w.x * 0.8, w.y * 0.8, w.z * 0.8), false)
          }
        if (c.still > 0.9) {
          for (const b of d.bodies) b.sleep()
          c.calm = 0 // whatever wakes it moves it freely again
        }
      } else c.still = 0
    }
  }

  // The solver can lose when a crowd squeezes a body against a wall. Whatever happened, no limb
  // ends a tick further than SLACK from its socket.
  reconnect(d, now) {
    for (const [p, c, a, b] of SOCKETS) {
      const po = p * STRIDE
      const co = c * STRIDE
      transform(pa3, 0, now, po, now, po + 3, a[0], a[1], a[2])
      transform(pb3, 0, now, co, now, co + 3, b[0], b[1], b[2])
      const ex = pa3[0] - pb3[0]
      const ey = pa3[1] - pb3[1]
      const ez = pa3[2] - pb3[2]
      const e = Math.hypot(ex, ey, ez)
      if (e <= SLACK) continue
      const k = (e - SLACK) / e
      now[co] += ex * k
      now[co + 1] = Math.max(0.1, now[co + 1] + ey * k)
      now[co + 2] += ez * k
      const body = d.bodies[c]
      body.setTranslation(vec(now[co], now[co + 1], now[co + 2]), true)
      // Move with the parent from here, so the same force does not tear it off again.
      const v = d.bodies[p].linvel()
      body.setLinvel(vec(v.x, v.y, v.z), true)
    }
  }

  // Longest distance of any part from its torso, for the tests (a stretched ragdoll shows here).
  worstStretch() {
    let m = 0
    for (const d of this.dolls) {
      const c = d.owner
      if (c) for (let p = STRIDE; p < N; p += STRIDE) m = Math.max(m, Math.hypot(c.now[p] - c.now[0], c.now[p + 1] - c.now[1], c.now[p + 2] - c.now[2]))
    }
    return m
  }
  activeBodies() {
    let n = 0
    for (const d of this.dolls) if (d.owner) for (const b of d.bodies) if (!b.isSleeping()) n++
    return n
  }
}
