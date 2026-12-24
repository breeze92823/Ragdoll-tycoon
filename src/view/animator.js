// Procedural animation. Each state writes a target pose; the current pose eases toward it,
// so every pair of states blends without explicit transitions.
import { ATTACKS, COMBAT, LIFE, MACHINE, MOVE } from '../config.js'
import { ACT } from '../sim/fighter.js'
import { angleDiff, clamp, damp, lerp, smooth, TAU } from '../core/math.js'
import { CH, CHANNELS } from './characters.js'

const T = new Float32Array(CHANNELS) // target pose being built
const D = Math.PI / 180
const outBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

export class Animator {
  constructor() {
    this.pose = new Float32Array(CHANNELS)
    this.reset()
  }
  reset() {
    this.pose.fill(0)
    this.pose[CH.SCALE] = 1
    this.phase = Math.random() * TAU
    this.time = Math.random() * 10
    this.landT = 9
    this.hurtT = 9
    this.hurtDir = 0
    this.hurtAmp = 0
    this.foot = 0
  }
  hurt(dir, heavy) {
    this.hurtT = 0
    this.hurtDir = dir
    this.hurtAmp = heavy ? 1.5 : 1
  }

  // Returns true on the frame a foot lands (for footsteps).
  update(f, dt) {
    let step = false
    if (f.hitstop > 0) return step // frozen on impact
    this.time += dt
    this.landT += dt
    this.hurtT += dt
    T.fill(0)
    T[CH.SCALE] = 1
    const p = this.pose
    const speed = Math.hypot(f.vx, f.vz)
    const rel = speed > 0.3 ? angleDiff(f.yaw, Math.atan2(f.vx, f.vz)) : 0
    let k = 15
    if (f.state === LIFE.DOWNED) k = this.crawl(f, speed, dt)
    else {
      this.idle(f)
      if (!f.grounded) {
        this.air(f)
        k = 18
      } else if (speed > 0.35) step = this.run(f, speed, rel, dt)
      this.carry(f)
      if (this.landT < 0.16) T[CH.Y] -= 0.16 * Math.sin((this.landT / 0.16) * Math.PI)
      if (f.act === ACT.ATTACK) k = this.attack(f)
      else if (f.act === ACT.KICK) k = this.kick(f)
      else if (f.act === ACT.REVIVE) this.revive()
      else if (f.act === ACT.VICTORY) this.victory()
      else if (f.act === ACT.SPAWN) this.spawn(f)
      else if (f.act === ACT.GETUP) k = this.getUp(f)
      if (f.armLost === 1) this.deadArm(CH.SLX)
      if (f.armLost === 2 && f.act !== ACT.ATTACK) this.deadArm(CH.SRX)
      if (this.hurtT < 0.3) {
        const a = this.hurtAmp * Math.sin((this.hurtT / 0.3) * Math.PI) * 0.5
        T[CH.TX] += Math.cos(this.hurtDir) * a
        T[CH.TZ] -= Math.sin(this.hurtDir) * a
        T[CH.HX] += Math.cos(this.hurtDir) * a * 0.8
        k = Math.max(k, 26)
      }
    }
    const e = damp(k, dt)
    for (let i = 0; i < CHANNELS; i++) p[i] += (T[i] - p[i]) * e
    return step
  }

  idle(f) {
    const b = Math.sin(this.time * 2.4)
    const fight = f.intent.useFace || f.player || f.human ? 1 : 0.4
    T[CH.Y] = -0.02 - 0.012 * b - 0.03 * fight
    T[CH.TX] = 0.05 + 0.02 * b
    T[CH.HX] = -0.05 - 0.02 * b
    T[CH.SLX] = -0.25 * fight + 0.03 * b
    T[CH.SLZ] = 0.16
    T[CH.EL] = -0.5 * fight
    T[CH.SRX] = -0.35
    T[CH.SRZ] = -0.18
    T[CH.ER] = -0.55
    T[CH.WX] = -1.15 + 0.03 * b
    T[CH.LLX] = -0.14 * fight
    T[CH.KL] = 0.2 * fight
    T[CH.LRX] = 0.12 * fight
    T[CH.KR] = 0.1 * fight
    T[CH.LLZ] = 0.05
    T[CH.LRZ] = -0.05
    if (f.state === LIFE.INJURED) {
      T[CH.TX] += 0.28 + 0.05 * Math.sin(this.time * 5)
      T[CH.HX] += 0.1
      T[CH.Y] -= 0.05
    }
  }

  // Resting arms of the types that hold no sword.
  carry(f) {
    const style = f.stats.style
    if (!style) return
    if (style === 'thrust') {
      T[CH.SRX] = -0.55
      T[CH.ER] = -0.9
      this.point(-2.75)
      return
    }
    const wide = f.type === 'sumo' ? 1 : 0
    const sway = 0.08 * Math.sin(this.time * 5)
    T[CH.SLX] = lerp(-1.05, -0.62, wide) + sway
    T[CH.SRX] = lerp(-1.05, -0.62, wide) - sway
    T[CH.EL] = T[CH.ER] = lerp(-1.75, -1.0, wide)
    T[CH.SLZ] = lerp(0.12, 0.5, wide)
    T[CH.SRZ] = -T[CH.SLZ]
    if (!wide) return
    T[CH.LLZ] += 0.16
    T[CH.LRZ] -= 0.16
    T[CH.Y] -= 0.05
    T[CH.TZ] = 0.07 * Math.sin(this.phase) // waddle
  }
  // Turns the wrist so the weapon points at `angle` (-PI/2 = straight ahead, -PI = up).
  point(angle) {
    T[CH.WX] = angle - T[CH.SRX] - T[CH.ER] - T[CH.TX]
  }

  // Straight right, straight left, then both hands.
  punch(f, wind, strike, done) {
    const out = strike * (1 - done * 0.8)
    const both = f.attack === 2
    const side = f.attack === 0 ? -1 : 1 // the striking arm: right, left
    const twist = both ? 0 : -side * lerp(-0.45 * wind, 0.6, strike) * (1 - done)
    T[CH.TY] = twist
    T[CH.HY] = -twist * 0.8
    T[CH.TX] = both ? lerp(-0.2 * wind, 0.42, out) : 0.12 + 0.14 * out
    for (const s of [-1, 1]) {
      const hits = both || s === side
      const x = s > 0 ? CH.SLX : CH.SRX
      T[x] = hits ? lerp(-0.85, -1.52, out) - (both ? T[CH.TX] * 0.6 : 0) : -1.1
      T[x + 1] = hits ? -twist : 0
      T[x + 2] = s * 0.12
      T[x + 3] = hits ? lerp(-2.1, -0.04, out) : -1.9
    }
    T[CH.LLX] = -0.5 * out - 0.1
    T[CH.KL] = 0.5 * out
    T[CH.LRX] = 0.45 * out
    T[CH.Y] -= 0.07 * out
  }
  thrust(f, wind, strike, done) {
    const out = strike * (1 - done)
    const low = f.attack === 2 ? 0.2 : 0
    T[CH.TY] = lerp(-0.6 * wind, 0.35, out)
    T[CH.HY] = -T[CH.TY] * 0.9
    T[CH.TX] = 0.1 + 0.24 * out
    T[CH.SRX] = lerp(-0.35, -1.5, out)
    T[CH.SRY] = -T[CH.TY]
    T[CH.ER] = lerp(-1.5, -0.06, out)
    T[CH.SLX] = lerp(-1.1, -0.5, out)
    T[CH.EL] = -0.9
    this.point(-Math.PI / 2 + low)
    T[CH.LLX] = -0.7 * out - 0.1
    T[CH.KL] = 0.6 * out
    T[CH.LRX] = 0.5 * out
    T[CH.Y] -= 0.1 * out
  }

  run(f, speed, rel, dt) {
    const q = clamp(speed / MOVE.walk, 0, 1.6)
    const cycle = lerp(1.7, 3.15, clamp(speed / MOVE.sprint, 0, 1)) // metres per two steps
    const before = this.phase
    this.phase = (this.phase + (speed * dt * TAU) / cycle) % TAU
    const s = Math.sin(this.phase)
    const c = Math.cos(this.phase)
    const amp = lerp(0.35, 1.0, clamp(q / 1.5, 0, 1))
    const cf = Math.cos(rel)
    const sf = Math.sin(rel)
    const w = clamp(speed / 1.6, 0, 1)
    T[CH.LLX] = lerp(T[CH.LLX], -amp * s * cf, w)
    T[CH.LRX] = lerp(T[CH.LRX], amp * s * cf, w)
    T[CH.LLZ] = 0.05 + amp * 0.55 * s * sf
    T[CH.LRZ] = -0.05 - amp * 0.55 * s * sf
    T[CH.KL] = lerp(T[CH.KL], 0.15 + Math.max(0, c * Math.sign(cf || 1)) * amp * 1.5, w)
    T[CH.KR] = lerp(T[CH.KR], 0.15 + Math.max(0, -c * Math.sign(cf || 1)) * amp * 1.5, w)
    T[CH.Y] = -0.03 - 0.075 * s * s * q + 0.02
    T[CH.TX] = 0.1 * q * cf + 0.05
    T[CH.TY] = 0.13 * s * q
    T[CH.TZ] = -0.05 * sf * q
    T[CH.HY] = -0.1 * s * q
    T[CH.SLX] = amp * 0.95 * s - 0.2
    T[CH.EL] = -0.75 * q
    T[CH.SRX] = -amp * 0.6 * s - 0.25
    T[CH.ER] = -0.7
    T[CH.WX] = -1.2
    if (f.state === LIFE.INJURED) {
      // Limp: one leg stiff, body dips onto the good one.
      const bad = f.legLost === 1 ? 1 : -1
      const dip = Math.max(0, s * bad)
      T[CH.Y] -= 0.09 * dip
      T[CH.ROLL] = 0.16 * dip * bad
      T[CH.TX] += 0.3
      const x = bad > 0 ? CH.LLX : CH.LRX
      T[x] *= 0.45
      T[x + 2] = 0.06
    }
    return Math.floor(before / Math.PI) !== Math.floor(this.phase / Math.PI)
  }

  air(f) {
    const up = clamp(f.vy / MOVE.jump, -1, 1)
    T[CH.LLX] = -0.75 + 0.35 * (1 - up)
    T[CH.KL] = 1.0
    T[CH.LRX] = 0.25
    T[CH.KR] = 0.7
    T[CH.SLX] = -0.9
    T[CH.SLZ] = 0.75
    T[CH.EL] = -0.4
    T[CH.SRZ] = -0.55
    T[CH.TX] = up > 0 ? 0.12 : -0.05
  }

  attack(f) {
    const atk = ATTACKS[f.attack]
    const w = atk.windup * (f.player || f.human ? 1 : COMBAT.aiWindup)
    const t = f.actT
    const strike = clamp((t - w) / atk.strike, 0, 1)
    const done = clamp((t - w - atk.strike) / atk.recover, 0, 1)
    const wind = clamp(t / w, 0, 1)
    const { style } = f.stats
    if (style) {
      if (style === 'punch') this.punch(f, wind, strike, done)
      else this.thrust(f, wind, strike, done)
    } else if (atk.style === 0) {
      const over = 0.22 * Math.sign(atk.to - atk.from) * smooth(done) // follow-through
      const blade = t < w ? atk.from * outBack(wind) : f.bladeAngle + over
      const twist = blade * 0.38
      T[CH.TY] = twist
      T[CH.HY] = -twist * 0.8
      T[CH.TX] = 0.14
      const p = clamp((blade - atk.from) / (atk.to - atk.from), 0, 1)
      T[CH.SRX] = -Math.PI / 2 - 0.25 + 0.5 * p
      T[CH.SRY] = blade - twist
      T[CH.SRZ] = 0
      T[CH.ER] = t < w ? -0.7 * (1 - wind) : -0.05
      T[CH.WX] = t < w ? -0.5 : -0.1
      T[CH.SLX] = 0.5
      T[CH.SLZ] = 0.6
      T[CH.EL] = -0.6
      T[CH.LLX] = -0.45 * strike - 0.1
      T[CH.KL] = 0.5 * strike
      T[CH.LRX] = 0.45 * strike
      T[CH.Y] -= 0.07 * strike
    } else {
      const p = t < w ? 0 : (f.bladeAngle - atk.from) / (atk.to - atk.from)
      T[CH.TX] = t < w ? -0.32 * wind : lerp(-0.32, 0.55, p) * (1 - done * 0.6)
      T[CH.SRX] = lerp(-3.35, -0.75, p) - T[CH.TX]
      T[CH.SLX] = lerp(-3.1, -0.7, p) - T[CH.TX]
      T[CH.SRZ] = 0.22
      T[CH.SLZ] = -0.3
      T[CH.ER] = t < w ? -0.9 * wind : lerp(-0.9, -0.05, p)
      T[CH.EL] = T[CH.ER]
      T[CH.WX] = lerp(-0.5, -0.25, p)
      T[CH.HX] = -T[CH.TX] * 0.6
      T[CH.Y] = lerp(0.1, -0.16, p) * (1 - done)
      T[CH.LLX] = -0.75 * p
      T[CH.KL] = 0.75 * p
      T[CH.LRX] = 0.55 * p
      T[CH.KR] = 0.3 * p
    }
    return strike > 0 && done < 0.25 ? 60 : t < w ? 34 : 14
  }

  kick(f) {
    const t = f.actT
    const back = clamp(t / 0.12, 0, 1)
    const hit = clamp((t - 0.12) / 0.07, 0, 1)
    const end = clamp((t - 0.26) / 0.16, 0, 1)
    T[CH.LRX] = lerp(0.8 * back, -1.65, hit) * (1 - end)
    T[CH.KR] = lerp(1.5 * back, 0.05, hit) * (1 - end)
    T[CH.LLX] = 0.12
    T[CH.TX] = -0.28 * hit * (1 - end)
    T[CH.SLX] = -0.8 * hit
    T[CH.SLZ] = 0.7
    T[CH.SRZ] = -0.6
    return 40
  }

  revive() {
    const b = Math.sin(this.time * 9)
    T[CH.Y] = -0.36
    T[CH.LLX] = -1.45
    T[CH.KL] = 1.5
    T[CH.LRX] = 0.1
    T[CH.KR] = 1.5
    T[CH.TX] = 0.5 + 0.09 * b
    T[CH.SLX] = -1.15 - 0.22 * b
    T[CH.SRX] = -1.15 - 0.22 * b
    T[CH.EL] = T[CH.ER] = -0.35
    T[CH.WX] = -2.2
    T[CH.HX] = 0.15
  }

  victory() {
    const b = Math.abs(Math.sin(this.time * 7))
    T[CH.Y] = 0.22 * b
    T[CH.SRX] = -2.9
    T[CH.SLX] = -2.7
    T[CH.SRZ] = -0.2 + 0.12 * Math.sin(this.time * 14)
    T[CH.SLZ] = 0.3
    T[CH.ER] = T[CH.EL] = -0.2
    T[CH.WX] = -0.1
    T[CH.HX] = -0.3
    T[CH.KL] = T[CH.KR] = 0.5 * (1 - b)
    T[CH.LLX] = T[CH.LRX] = -0.28 * (1 - b)
  }

  spawn(f) {
    const t = clamp(f.actT / MACHINE.stepOut, 0, 1)
    T[CH.SCALE] = 0.35 + 0.65 * outBack(t)
    T[CH.Y] = 0.45 * Math.sin(t * Math.PI)
    T[CH.SLZ] = 1.1 * (1 - t)
    T[CH.SRZ] = -1.1 * (1 - t)
    this.pose[CH.SCALE] = T[CH.SCALE]
  }

  getUp(f) {
    const t = clamp(f.actT / 0.6, 0, 1)
    const up = smooth(clamp(t / 0.65, 0, 1))
    T[CH.Y] = lerp(-0.42, 0.16 * Math.sin(clamp((t - 0.5) * 2, 0, 1) * Math.PI), up)
    T[CH.TX] = lerp(0.9, 0, up)
    T[CH.LLX] = lerp(-1.5, -0.1, up)
    T[CH.KL] = lerp(1.9, 0.1, up)
    T[CH.LRX] = lerp(-0.6, 0.1, up)
    T[CH.KR] = lerp(1.8, 0.1, up)
    if (t > 0.5) {
      T[CH.SLZ] = 0.9
      T[CH.SRZ] = -0.9
    }
    return 16
  }

  deadArm(ch) {
    const side = ch === CH.SLX ? 1 : -1
    T[ch] = 0.06 + 0.12 * Math.sin(this.time * 6)
    T[ch + 1] = 0
    T[ch + 2] = side * 0.05
    T[ch + 3] = -0.05
    if (side < 0) T[CH.WX] = -0.3
  }

  crawl(f, speed, dt) {
    const slide = Math.hypot(f.kx, f.kz)
    this.phase = (this.phase + dt * (1.6 + speed * 4)) % TAU
    const s = Math.sin(this.phase)
    const c = Math.cos(this.phase)
    T[CH.PITCH] = 1.42
    T[CH.Y] = -DOWN_Y
    T[CH.FWD] = -0.35
    T[CH.ROLL] = 0.1 * s
    T[CH.TX] = -0.14
    T[CH.TZ] = 0.12 * c
    T[CH.HX] = -0.62 + 0.16 * Math.sin(this.time * 3)
    T[CH.HY] = 0.3 * Math.sin(this.time * 1.7)
    T[CH.SLX] = -2.5 + 0.55 * s
    T[CH.SRX] = -2.5 - 0.55 * s
    T[CH.SLZ] = 0.35
    T[CH.SRZ] = -0.35
    T[CH.EL] = -0.5 - 0.35 * c
    T[CH.ER] = -0.5 + 0.35 * c
    T[CH.LLX] = -0.18 - 0.25 * Math.max(0, -s)
    T[CH.LRX] = -0.18 - 0.25 * Math.max(0, s)
    T[CH.LLZ] = 0.22
    T[CH.LRZ] = -0.22
    T[CH.KL] = 0.3 + 0.3 * Math.max(0, -s)
    T[CH.KR] = 0.3 + 0.3 * Math.max(0, s)
    T[CH.WX] = -0.6
    if (slide > 2.5) {
      // Kicked: tumble with flailing limbs.
      T[CH.ROLL] = Math.sin(this.time * 20) * 0.8
      T[CH.Y] += 0.14
      T[CH.SLZ] = 1.2
      T[CH.SRZ] = -1.2
    }
    return 11
  }
}
const DOWN_Y = 0.6
