// Pooled particles, slash trails and flying banknotes.
import { BoxGeometry, BufferAttribute, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, ShaderMaterial, Vector3, Euler } from 'three'
import { ATTACKS, WEAPONS } from '../config.js'
import { clamp, damp } from '../core/math.js'
import { noteTexture, spriteTexture } from './textures.js'
import { Quads } from './quads.js'

const cell = (i) => {
  const x = (i % 4) / 4
  const y = 1 - (((i / 4) | 0) + 1) / 2
  return [x + 0.004, y + 0.008, x + 0.246, y + 0.492]
}
export const SPRITE = { PUFF: cell(0), STREAK: cell(1), STAR: cell(2), SPARK: cell(3), RING: cell(4), BLOB: cell(5), CROSS: cell(6), GLOW: cell(7) }
const rand = (a, b) => a + Math.random() * (b - a)

const MAXP = 420
export class Particles {
  constructor(scene) {
    this.quads = new Quads(scene, spriteTexture(), MAXP + 260)
    this.pool = Array.from({ length: MAXP }, () => ({ life: 0 }))
    this.next = 0
    this.scale = 1
  }
  spawn(sprite, x, y, z, vx, vy, vz, size, life, r, g, b, { grow = 0, gravity = 0, drag = 0, add = 0, spin = 0, flat = 0, alpha = 1, aim = false } = {}) {
    const p = this.pool[this.next]
    this.next = (this.next + 1) % MAXP
    p.sprite = sprite
    p.x = x; p.y = y; p.z = z
    p.vx = vx; p.vy = vy; p.vz = vz
    p.size = size
    p.life = p.max = life
    p.r = r; p.g = g; p.b = b
    p.grow = grow
    p.gravity = gravity
    p.drag = drag
    p.add = add
    p.spin = spin
    p.rot = spin ? Math.random() * 6 : 0
    p.flat = flat
    p.alpha = alpha
    p.aim = aim
  }
  count(n) {
    return Math.max(1, Math.round(n * this.scale))
  }

  // Impact: a hot core, streaks along the hit and a couple of stars.
  hit(x, y, z, dx, dz, power, heavy) {
    this.spawn(SPRITE.GLOW, x, y, z, 0, 0, 0, 1.5 * power, 0.12, 1, 0.95, 0.7, { add: 1, grow: 5 })
    if (heavy) this.spawn(SPRITE.RING, x, y, z, 0, 0, 0, 0.7, 0.22, 1, 0.9, 0.5, { add: 1, grow: 13 })
    for (let i = this.count(heavy ? 13 : 8); i--; ) {
      const s = rand(3, 9) * power
      this.spawn(SPRITE.STREAK, x, y, z, dx * s + rand(-3, 3), rand(-1, 5), dz * s + rand(-3, 3), rand(0.25, 0.5), rand(0.14, 0.3), 1, rand(0.75, 1), 0.4, { gravity: 14, add: 0.7, aim: true })
    }
    for (let i = this.count(heavy ? 4 : 2); i--; ) this.spawn(SPRITE.STAR, x, y, z, dx * 3 + rand(-2.5, 2.5), rand(2, 5), dz * 3 + rand(-2.5, 2.5), rand(0.16, 0.3), rand(0.35, 0.6), 1, 0.85, 0.25, { gravity: 13, spin: rand(-9, 9) })
  }
  dust(x, z, n, spread = 1, y = 0.12) {
    for (let i = this.count(n); i--; ) {
      const a = Math.random() * 6.28
      const s = rand(0.6, 2.2) * spread
      this.spawn(SPRITE.PUFF, x + Math.cos(a) * 0.2, y, z + Math.sin(a) * 0.2, Math.cos(a) * s, rand(0.3, 1.2), Math.sin(a) * s, rand(0.25, 0.5), rand(0.35, 0.7), 0.86, 0.8, 0.7, { drag: 3, grow: 0.9, alpha: 0.55 })
    }
  }
  poof(x, y, z, n, r = 1, g = 1, b = 1) {
    for (let i = this.count(n); i--; ) {
      const a = Math.random() * 6.28
      const s = rand(1, 4)
      this.spawn(SPRITE.PUFF, x, y + rand(-0.4, 0.6), z, Math.cos(a) * s, rand(0.2, 3), Math.sin(a) * s, rand(0.35, 0.75), rand(0.35, 0.65), r, g, b, { drag: 4, grow: 0.8, alpha: 0.8 })
    }
  }
  sparkle(x, y, z, n, r, g, b, spread = 1) {
    for (let i = this.count(n); i--; ) {
      const a = Math.random() * 6.28
      const s = rand(0.5, 3.5) * spread
      this.spawn(SPRITE.SPARK, x, y, z, Math.cos(a) * s, rand(1, 6) * spread, Math.sin(a) * s, rand(0.16, 0.36), rand(0.4, 0.9), r, g, b, { gravity: 6, add: 0.6, spin: rand(-6, 6), drag: 1 })
    }
  }
  ring(x, y, z, size, r, g, b, life = 0.45) {
    this.spawn(SPRITE.RING, x, y, z, 0, 0, 0, size * 0.25, life, r, g, b, { flat: 1, add: 0.7, grow: (size * 0.75) / life })
  }

  update(dt, camera) {
    const e = camera.matrixWorld.elements
    const q = this.quads
    for (let i = 0; i < MAXP; i++) {
      const p = this.pool[i]
      if (p.life <= 0) continue
      p.life -= dt
      if (p.life <= 0) continue
      if (p.drag) {
        const d = damp(p.drag, dt)
        p.vx -= p.vx * d
        p.vy -= p.vy * d
        p.vz -= p.vz * d
      }
      p.vy -= p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.y < 0.05 && !p.flat) {
        p.y = 0.05
        p.vy *= -0.35
      }
      p.size += p.grow * dt
      const t = p.life / p.max
      let w = p.size
      let h = p.size
      let rot = (p.rot += p.spin * dt)
      if (p.aim) {
        const sx = p.vx * e[0] + p.vy * e[1] + p.vz * e[2]
        const sy = p.vx * e[4] + p.vy * e[5] + p.vz * e[6]
        rot = Math.atan2(sy, sx)
        w = p.size * (1 + Math.hypot(sx, sy) * 0.1)
        h = p.size * 0.8
      }
      q.add(p.x, p.y, p.z, w, h, p.sprite, p.r, p.g, p.b, p.alpha * Math.min(1, t * 2.2), rot, p.flat, p.add)
    }
  }
}

// --- Slash trails: a curved strip bent in the vertex shader --------------------------------
const MAXT = 20
const SEGS = 22
export class Trails {
  constructor(scene) {
    const g = new InstancedBufferGeometry()
    const pos = []
    const idx = []
    for (let i = 0; i <= SEGS; i++) {
      pos.push(i / SEGS, 0, 0, i / SEGS, 1, 0)
      if (i < SEGS) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setIndex(idx)
    const attr = (name, n) => {
      const a = new InstancedBufferAttribute(new Float32Array(MAXT * n), n)
      a.setUsage(DynamicDrawUsage)
      g.setAttribute(name, a)
      return a
    }
    this.pos = attr('iPos', 4) // xyz, yaw
    this.arc = attr('iArc', 4) // from, to, inner radius, outer radius
    this.opt = attr('iOpt', 2) // tilt, style
    this.col = attr('iCol', 4)
    this.g = g
    this.mesh = new Mesh(g, new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec4 iPos; attribute vec4 iArc; attribute vec2 iOpt; attribute vec4 iCol; varying vec4 vC; varying vec2 vP;
        void main(){
          float a = mix(iArc.x, iArc.y, position.x);
          float r = mix(iArc.z, iArc.w, position.y);
          vec3 p = iOpt.y > 0.5 ? vec3(0.0, sin(a) * r, cos(a) * r) : vec3(sin(a) * r, 0.0, cos(a) * r);
          if (iOpt.y < 0.5) p = vec3(p.x * cos(iOpt.x), p.x * sin(iOpt.x), p.z);
          float c = cos(iPos.w), s = sin(iPos.w);
          p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + iPos.xyz;
          vP = position.xy; vC = iCol;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec4 vC; varying vec2 vP;
        void main(){
          float edge = smoothstep(1.0, 0.86, vP.y);
          float body = pow(vP.x, 1.7) * pow(vP.y, 1.4);
          float hot = smoothstep(0.68, 0.9, vP.y) * edge * vP.x;
          float a = min(1.0, body * edge * 0.75 + hot * 0.9) * vC.a;
          gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), hot * 0.8) * a, a * 0.7);
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 18
    scene.add(this.mesh)
    this.list = Array.from({ length: MAXT }, () => ({ on: false }))
  }
  start(f, color) {
    let t = this.list.find((q) => !q.on)
    if (!t) t = this.list.reduce((a, b) => (a.age > b.age ? a : b))
    t.on = true
    t.age = 0
    t.f = f
    t.swing = f.swing
    t.atk = ATTACKS[f.attack]
    t.r = color[0]
    t.g = color[1]
    t.b = color[2]
    t.reach = WEAPONS[f.weapon].reach * f.stats.reach * t.atk.reach + 0.12
    t.y0 = f.stats.h
    t.angle = t.atk.from
    t.player = f.player
  }
  update(dt, alpha) {
    let n = 0
    for (const t of this.list) {
      if (!t.on) continue
      const f = t.f
      const live = f.active && f.swing === t.swing && f.act === 1
      if (live) t.angle = f.bladeAngle
      const done = !live || t.angle === t.atk.to
      if (done) t.age += dt
      const fade = 1 - t.age / 0.17
      if (fade <= 0) {
        t.on = false
        continue
      }
      if (live || t.x === undefined || t.age === 0) {
        t.x = f.px + (f.x - f.px) * alpha
        t.y = f.py + (f.y - f.py) * alpha
        t.z = f.pz + (f.z - f.pz) * alpha
        t.yaw = f.yaw
      }
      let from = t.atk.from
      let to = t.angle
      let y = t.y + 1.22 * t.y0
      if (t.atk.style === 1) {
        // Overhead chop: from behind the head down to the ground in front.
        const p = (t.angle - t.atk.from) / (t.atk.to - t.atk.from)
        from = 2.5
        to = 2.5 - 2.95 * p
        y = t.y + 1.25 * t.y0
      }
      from += (to - from) * (1 - fade) * 0.75 // the tail catches up
      this.pos.setXYZW(n, t.x, y, t.z, t.yaw)
      this.arc.setXYZW(n, from, to, 0.55, t.reach)
      this.opt.setXY(n, t.atk.tilt, t.atk.style)
      this.col.setXYZW(n, t.r, t.g, t.b, fade * (t.player ? 1 : 0.55))
      n++
    }
    this.g.instanceCount = n
    this.mesh.visible = n > 0
    if (n) for (const a of [this.pos, this.arc, this.opt, this.col]) a.needsUpdate = true
  }
}

// --- Banknotes ----------------------------------------------------------------------------------
const MAXN = 72
const m = new Matrix4()
const v = new Vector3()
const s = new Vector3()
const q = new Quaternion()
const e = new Euler()
export class Notes {
  constructor(scene) {
    this.mesh = new InstancedMesh(new BoxGeometry(0.62, 0.32, 0.03), new MeshBasicMaterial({ map: noteTexture(), alphaTest: 0.5 }), MAXN)
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    scene.add(this.mesh)
    this.pool = Array.from({ length: MAXN }, () => ({ on: false }))
    this.pending = 0 // cash still in the air
    this.onArrive = null // (value, index in burst)
    this.perBurst = 7
  }
  burst(x, y, z, cash, mine) {
    const n = mine ? this.perBurst : Math.ceil(this.perBurst / 2)
    let left = cash
    for (let i = 0; i < n; i++) {
      const p = this.pool.find((k) => !k.on)
      const share = i === n - 1 ? left : Math.floor(cash / n)
      if (!p) break
      left -= share
      this.pending += share
      const a = Math.random() * 6.28
      const r = rand(1.2, 3.4)
      p.on = true
      p.value = share
      p.index = i
      p.t = 0
      p.x = x
      p.y = y
      p.z = z
      p.vx = Math.cos(a) * r
      p.vy = rand(4.5, 7.5)
      p.vz = Math.sin(a) * r
      p.wait = 0.5 + i * 0.055
      p.rx = rand(0, 6)
      p.ry = rand(0, 6)
      p.sp = rand(5, 10)
    }
  }
  update(dt, tx, ty, tz, camera) {
    let n = 0
    for (const p of this.pool) {
      if (!p.on) continue
      p.t += dt
      let size = 1
      if (p.t < p.wait) {
        p.vy -= 17 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        if (p.y < 0.15) {
          p.y = 0.15
          p.vy *= -0.4
          p.vx *= 0.6
          p.vz *= 0.6
        }
        p.rx += p.sp * dt
        p.sx = p.x
        p.sy = p.y
        p.sz = p.z
      } else {
        const k = clamp((p.t - p.wait) / 0.42, 0, 1)
        const u = k * k
        p.x = p.sx + (tx - p.sx) * u
        p.y = p.sy + (ty - p.sy) * u + Math.sin(k * Math.PI) * 1.3
        p.z = p.sz + (tz - p.sz) * u
        size = 1 - 0.45 * u
        p.rx += p.sp * dt * 0.4
        if (k >= 1) {
          p.on = false
          this.pending -= p.value
          this.onArrive?.(p.value, p.index)
          continue
        }
      }
      // Mostly face the camera so the notes read as money.
      q.copy(camera.quaternion).multiply(q2.setFromEuler(e.set(Math.sin(p.rx) * 0.7, Math.cos(p.ry + p.rx * 0.6) * 0.7, Math.sin(p.rx * 0.7) * 0.5)))
      this.mesh.setMatrixAt(n++, m.compose(v.set(p.x, p.y, p.z), q, s.set(size, size, size)))
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (n) this.mesh.instanceMatrix.needsUpdate = true
  }
}
const q2 = new Quaternion()
