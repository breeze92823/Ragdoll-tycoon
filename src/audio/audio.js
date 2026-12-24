// All sound is synthesised here: short effects as sample buffers, music as three looping
// layers rendered in small slices so loading never stalls a frame.
import { clamp } from '../core/math.js'

const RATE = 24000
const TAU = Math.PI * 2
const rnd = () => Math.random() * 2 - 1

function make(len, fn) {
  const d = new Float32Array(Math.floor(len * RATE))
  for (let i = 0; i < d.length; i++) d[i] = fn(i / RATE, i)
  // Short fade so no buffer ends with a click.
  const n = Math.min(d.length, 200)
  for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n
  return d
}
// One-pole low-passed and band noise
function noise(cut) {
  let y = 0
  return (c = cut) => (y += (rnd() - y) * clamp((c / RATE) * TAU, 0, 1))
}
function band(lo, hi) {
  const a = noise(hi)
  let l = 0
  return (h = hi, w = lo) => {
    const v = a(h)
    l += (v - l) * clamp((w / RATE) * TAU, 0, 1)
    return v - l
  }
}
function sweep(f0, f1, len, curve = 3) {
  let p = 0
  return (t) => {
    p += (f1 + (f0 - f1) * Math.exp((-t / len) * curve)) / RATE
    return Math.sin(p * TAU)
  }
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d))
const chime = (t, f, d) => (Math.sin(t * f * TAU) + 0.35 * Math.sin(t * f * 2.01 * TAU) + 0.12 * Math.sin(t * f * 3.98 * TAU)) * Math.exp(-t / d)
const seq = (t, notes, gap, d) => notes.reduce((s, f, i) => (t >= i * gap ? s + chime(t - i * gap, f, d) : s), 0)

const RECIPES = {
  swing: () => {
    const n = band(500, 2600)
    return make(0.2, (t) => n(1200 + 3600 * Math.sin((t / 0.2) * Math.PI), 500) * Math.sin((t / 0.2) * Math.PI) ** 2 * 1.9)
  },
  swingHeavy: () => {
    const n = band(250, 2000)
    return make(0.3, (t) => n(700 + 2600 * Math.sin((t / 0.3) * Math.PI), 250) * Math.sin((t / 0.3) * Math.PI) ** 2 * 2.3)
  },
  hit: () => {
    const b = sweep(210, 62, 0.09)
    const n = band(300, 5200)
    return make(0.26, (t) => b(t) * env(t, 0.002, 0.06) * 0.95 + n() * env(t, 0.001, 0.028) * 1.5 + chime(t, 1730, 0.05) * 0.13)
  },
  hitHeavy: () => {
    const b = sweep(170, 40, 0.16)
    const n = band(150, 4200)
    return make(0.45, (t) => Math.tanh(b(t) * env(t, 0.002, 0.14) * 1.7) * 0.9 + n() * env(t, 0.001, 0.05) * 1.7 + chime(t, 1180, 0.09) * 0.12)
  },
  kill: () => {
    const b = sweep(320, 36, 0.24)
    const n = band(120, 6500)
    return make(0.6, (t) => Math.tanh(b(t) * env(t, 0.002, 0.2) * 2) * 0.85 + n(6500 * Math.exp(-t * 7) + 300) * env(t, 0.001, 0.11) * 1.5 + seq(t, [660, 990], 0.05, 0.1) * 0.13)
  },
  thud: () => {
    const b = sweep(120, 44, 0.1)
    const n = noise(700)
    return make(0.26, (t) => b(t) * env(t, 0.003, 0.07) * 0.9 + n() * env(t, 0.002, 0.05) * 1.6)
  },
  foot: () => {
    const n = band(180, 1100)
    return make(0.09, (t) => n() * env(t, 0.004, 0.022) * 1.7)
  },
  jump: () => {
    const b = sweep(240, 520, 0.14, 2)
    return make(0.17, (t) => b(t) * Math.sin((t / 0.17) * Math.PI) * 0.35)
  },
  down: () => {
    let p = 0
    return make(0.55, (t) => {
      p += (620 * Math.exp(-t * 2.6) + 22 * Math.sin(t * 45)) / RATE
      return Math.sin(p * TAU) * Math.sin((t / 0.55) * Math.PI) ** 0.6 * 0.4
    })
  },
  limb: () => {
    const n = band(900, 6000)
    return make(0.22, (t) => n() * (env(t, 0.001, 0.012) + (t > 0.05 ? env(t - 0.05, 0.001, 0.02) : 0)) * 1.9 + Math.sin(t * 150 * TAU) * env(t, 0.002, 0.06) * 0.5)
  },
  kick: () => {
    const b = sweep(260, 70, 0.1)
    const n = band(200, 2400)
    return make(0.3, (t) => Math.tanh(b(t) * 1.6) * env(t, 0.002, 0.09) + n() * env(t, 0.001, 0.04) * 1.2)
  },
  block: () => make(0.25, (t) => (chime(t, 1420, 0.07) + chime(t, 2130, 0.05)) * 0.28),
  reviveTick: () => make(0.13, (t) => chime(t, 520, 0.045) * 0.4),
  reviveStop: () => {
    const b = sweep(330, 150, 0.16)
    return make(0.22, (t) => Math.sign(b(t)) * env(t, 0.004, 0.08) * 0.16)
  },
  revived: () => make(0.9, (t) => seq(t, [523, 659, 784, 1047, 1319], 0.06, 0.24) * 0.24),
  respawn: () => make(0.7, (t) => seq(t, [392, 523, 784], 0.08, 0.22) * 0.25),
  gateCreak: () => {
    let p = 0
    const n = band(300, 1700)
    return make(0.72, (t) => {
      p += (130 + 60 * Math.sin(t * 7) + 38 * Math.sin(t * 23)) / RATE
      const saw = (p % 1) * 2 - 1
      return (saw * 0.2 * (0.6 + 0.4 * Math.sin(t * 60)) + n() * 0.32) * Math.sin((t / 0.72) * Math.PI) ** 0.7
    })
  },
  latch: () => {
    const n = band(200, 3400)
    const b = sweep(180, 70, 0.08)
    return make(0.3, (t) => n() * (env(t, 0.001, 0.02) + (t > 0.07 ? env(t - 0.07, 0.001, 0.03) * 0.8 : 0)) * 1.8 + b(t) * env(t, 0.001, 0.07) * 0.8 + chime(t, 860, 0.05) * 0.12)
  },
  part: () => {
    const n = band(150, 3000)
    const b = sweep(200, 60, 0.1)
    return make(0.32, (t) => b(t) * env(t, 0.001, 0.09) + n() * env(t, 0.001, 0.03) * 1.3 + chime(t, 700, 0.09) * 0.2)
  },
  built: () => make(1.3, (t) => seq(t, [523, 659, 784, 1047, 784, 1047, 1319], 0.085, 0.3) * 0.22),
  evolve: () => {
    const n = band(60, 700)
    const b = sweep(48, 130, 0.9)
    return make(1.2, (t) => Math.tanh(b(t) * 1.4) * Math.sin(Math.min(1, t / 0.95) * Math.PI) ** 0.5 * 0.5 + n() * Math.sin(Math.min(1, t / 1.1) * Math.PI) * 1.1)
  },
  brew: () => {
    let p = 0
    return make(0.9, (t) => {
      p += (190 + 150 * Math.sin(t * 34) + 120 * t) / RATE
      return Math.sin(p * TAU) * Math.abs(Math.sin(t * 17)) * (1 - t / 0.9) * 0.4
    })
  },
  mutant: () => make(0.9, (t) => seq(t, [440, 554, 740, 988, 1480], 0.055, 0.26) * 0.26),
  denied: () => make(0.26, (t) => (seq(t, [233, 175], 0.09, 0.09) + Math.sign(Math.sin(t * 175 * TAU)) * env(t, 0.004, 0.07) * 0.12) * 0.4),
  pop: () => {
    const b = sweep(300, 900, 0.07, 2)
    const n = noise(3000)
    return make(0.2, (t) => b(t) * env(t, 0.003, 0.045) * 0.7 + n() * env(t, 0.001, 0.02) * 0.6)
  },
  cash: () => make(0.2, (t) => (chime(t, 1244, 0.05) + chime(Math.max(0, t - 0.035), 1864, 0.06) * (t > 0.035 ? 1 : 0)) * 0.22),
  combo: () => make(0.12, (t) => chime(t, 880, 0.035) * 0.22),
  multi: () => make(0.6, (t) => seq(t, [587, 880, 1175], 0.07, 0.17) * 0.27),
  fanfare: () => make(1.9, (t) => seq(t, [523, 523, 523, 698, 880, 784, 1047], 0.13, 0.4) * 0.24),
  spawn: () => {
    const n = band(200, 1600)
    return make(0.35, (t) => n() * Math.sin((t / 0.35) * Math.PI) * 0.9)
  },
  ui: () => make(0.07, (t) => chime(t, 990, 0.018) * 0.32),
  hurt: () => {
    const b = sweep(190, 80, 0.12)
    return make(0.24, (t) => Math.tanh(b(t) * 2) * env(t, 0.003, 0.08) * 0.75)
  },
}
// name: [volume, priority, minimum gap in s]
const MIX = {
  swing: [0.4, 2, 0.03], swingHeavy: [0.5, 2, 0.05], hit: [0.75, 4, 0.03], hitHeavy: [0.9, 5, 0.04], kill: [0.95, 6, 0.05], thud: [0.5, 1, 0.06], foot: [0.16, 0, 0.05],
  jump: [0.4, 1, 0.05], down: [0.45, 4, 0.12], limb: [0.7, 5, 0.1], kick: [0.9, 5, 0.05], block: [0.5, 2, 0.08], reviveTick: [0.55, 4, 0.1], reviveStop: [0.7, 4, 0.1],
  revived: [0.8, 6, 0.1], respawn: [0.6, 5, 0.2], gateCreak: [0.6, 3, 0.1], latch: [0.85, 5, 0.1], part: [0.9, 6, 0.04], built: [0.9, 7, 0.5], pop: [0.6, 4, 0.08],
  evolve: [0.95, 8, 0.5], brew: [0.7, 6, 0.3], mutant: [0.8, 7, 0.2], denied: [0.7, 7, 0.1],
  cash: [0.5, 3, 0.025], combo: [0.5, 2, 0.03], multi: [0.7, 6, 0.1], fanfare: [0.9, 8, 0.5], spawn: [0.3, 1, 0.1], ui: [0.6, 7, 0.02], hurt: [0.8, 5, 0.1],
}
const MAX_VOICES = 20

export class Audio {
  constructor() {
    this.ctx = null
    this.voices = []
    this.last = {}
    this.musicVol = 0.6
    this.sfxVol = 0.85
    this.heat = 0
    this.lx = this.lz = 0
    this.rx = 1
    this.rz = 0
    const start = () => this.unlock()
    for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, start, { passive: true })
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return
      if (document.hidden) this.ctx.suspend()
      else this.ctx.resume()
    })
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume()
      return
    }
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    const c = (this.ctx = new AC())
    this.master = c.createDynamicsCompressor() // soft limiter: loud moments never clip
    this.master.threshold.value = -14
    this.master.ratio.value = 9
    this.master.attack.value = 0.003
    this.master.release.value = 0.16
    const out = c.createGain()
    out.gain.value = 0.85
    this.master.connect(out).connect(c.destination)
    this.sfx = c.createGain()
    this.music = c.createGain()
    this.duck = c.createGain()
    this.sfx.connect(this.master)
    this.music.connect(this.duck).connect(this.master)
    this.setVolumes(this.musicVol, this.sfxVol)
    this.buffers = {}
    this.queue = Object.keys(RECIPES)
    // The sounds of the first seconds come first.
    for (const k of ['swing', 'hit', 'hitHeavy', 'swingHeavy', 'kill', 'foot', 'part', 'ui']) this.load(k)
    this.layers = null
    this.renderer = renderMusic()
  }
  load(name) {
    if (this.buffers[name]) return this.buffers[name]
    const d = RECIPES[name]()
    const b = this.ctx.createBuffer(1, d.length, RATE)
    b.copyToChannel(d, 0)
    return (this.buffers[name] = b)
  }

  setVolumes(music, sfx) {
    this.musicVol = music
    this.sfxVol = sfx
    if (!this.ctx) return
    this.music.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.05)
    this.sfx.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05)
  }

  // Plays a sound. With a position it is panned and fades with distance.
  play(name, { x, z, vol = 1, rate = 1, vary = 0.07, boost = 0 } = {}) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    const [base, prio, gap] = MIX[name]
    const now = c.currentTime
    if (now - (this.last[name] ?? -1) < gap) return
    let v = base * vol * (1 - Math.random() * 0.14)
    let pan = 0
    if (x !== undefined) {
      const dx = x - this.lx
      const dz = z - this.lz
      const d = Math.hypot(dx, dz)
      v *= 1 / (1 + (d / 7) ** 2)
      if (v < 0.012) return
      pan = d > 1 ? clamp(((dx * this.rx + dz * this.rz) / d) * Math.min(1, d / 8), -1, 1) * 0.7 : 0
    }
    if (this.voices.length >= MAX_VOICES) {
      // Steal the least important voice, or give up if everything playing matters more.
      let worst = null
      for (const q of this.voices) if (!worst || q.score < worst.score) worst = q
      if (worst.score > prio + boost + v) return
      worst.src.stop()
      this.voices.splice(this.voices.indexOf(worst), 1)
    }
    this.last[name] = now
    const src = c.createBufferSource()
    src.buffer = this.load(name)
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary)
    const g = c.createGain()
    g.gain.value = v
    src.connect(g)
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner()
      p.pan.value = pan
      g.connect(p).connect(this.sfx)
    } else g.connect(this.sfx)
    const voice = { src, score: prio + boost + v }
    this.voices.push(voice)
    src.onended = () => {
      const i = this.voices.indexOf(voice)
      if (i >= 0) this.voices.splice(i, 1)
      g.disconnect()
    }
    src.start()
  }

  // Lowers the music for a moment so big events stand out.
  dip(amount = 0.45, time = 0.7) {
    if (!this.ctx) return
    const g = this.duck.gain
    const t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setTargetAtTime(amount, t, 0.03)
    g.setTargetAtTime(1, t + time, 0.35)
  }

  update(dt, x, z, yaw, fighting) {
    this.lx = x
    this.lz = z
    this.rx = -Math.cos(yaw)
    this.rz = Math.sin(yaw)
    if (!this.ctx) return
    if (this.queue.length) this.load(this.queue.shift())
    if (this.renderer) {
      const until = performance.now() + 4
      let r
      do r = this.renderer.next()
      while (!r.done && performance.now() < until)
      if (r.done) {
        this.renderer = null
        this.startMusic(r.value)
      }
    }
    this.heat += (fighting - this.heat) * (1 - Math.exp(-dt * (fighting > this.heat ? 1.6 : 0.45)))
    if (this.layers) {
      const t = this.ctx.currentTime
      this.layers[1].gain.setTargetAtTime(0.35 + 0.65 * this.heat, t, 0.1)
      this.layers[2].gain.setTargetAtTime(this.heat * this.heat, t, 0.1)
    }
  }
  startMusic(tracks) {
    const at = this.ctx.currentTime + 0.1
    this.layers = tracks.map((d, i) => {
      const b = this.ctx.createBuffer(1, d.length, RATE)
      b.copyToChannel(d, 0)
      const s = this.ctx.createBufferSource()
      s.buffer = b
      s.loop = true
      const g = this.ctx.createGain()
      g.gain.value = i === 0 ? 1 : 0
      s.connect(g).connect(this.music)
      s.start(at)
      return g
    })
  }
}

// Eight bars at 126 BPM in three layers: groove, drums, battle.
function* renderMusic() {
  const beat = 60 / 126
  const bars = 8
  const len = Math.round(bars * 4 * beat * RATE)
  const out = [new Float32Array(len), new Float32Array(len), new Float32Array(len)]
  let work = 0
  function* note(layer, start, dur, fn) {
    const d = out[layer]
    const s = Math.round(start * beat * RATE)
    const n = Math.round(dur * RATE)
    for (let i = 0; i < n; i++) d[(s + i) % len] += fn(i / RATE) * Math.min(1, (n - i) / 300) // tails wrap, so the loop is seamless
    if ((work += n) > 6000) {
      work = 0
      yield
    }
  }
  const f = (m) => 440 * 2 ** ((m - 69) / 12)
  const pluck = (hz, d, bright = 0.4) => (t) => (Math.sin(t * hz * TAU) + bright * Math.sin(t * hz * 2 * TAU) * Math.exp(-t * 9) + bright * 0.6 * Math.sin(t * hz * 3 * TAU) * Math.exp(-t * 16)) * Math.min(1, t * 300) * Math.exp(-t / d)
  const bass = (hz) => (t) => {
    const p = (t * hz) % 1
    return (Math.sin(t * hz * TAU) * 0.8 + (p < 0.5 ? 0.22 : -0.22) * Math.exp(-t * 7)) * Math.min(1, t * 200) * Math.exp(-t * 3.2)
  }
  // D G Bm A, then D G Em A
  const chords = [[50, 54, 57], [55, 59, 62], [47, 50, 54], [45, 49, 52], [50, 54, 57], [55, 59, 62], [52, 55, 59], [45, 49, 52]]
  const tune = [
    [0, 74], [0.75, 78], [1.5, 81], [2.5, 78], [3, 76], [4, 79], [4.75, 78], [5.5, 74], [7, 71], [8, 74], [8.75, 78], [9.5, 83], [10.5, 81], [11, 78], [12, 76], [13.5, 73], [14.5, 76],
    [16, 74], [16.75, 78], [17.5, 81], [18.5, 86], [19, 83], [20, 81], [21.5, 79], [22.5, 78], [24, 76], [24.75, 79], [25.5, 83], [26.5, 81], [28, 81], [29, 76], [30, 73], [31, 76],
  ]
  for (let b = 0; b < bars; b++) {
    const c = chords[b]
    for (const [o, k] of [[0, 0], [0.75, 0], [1.5, 12], [2, 0], [2.75, 7], [3.5, 12]]) yield* note(0, b * 4 + o, 0.42, ((h) => (t) => h(t) * 0.34)(bass(f(c[0] - 12 + k))))
    for (const o of [0.5, 1.5, 2.5, 3.5]) for (const m of c) yield* note(0, b * 4 + o, 0.3, ((h) => (t) => h(t) * 0.085)(pluck(f(m + 12), 0.11)))
    for (let s = 0; s < 16; s++) yield* note(2, b * 4 + s / 4, 0.18, ((h) => (t) => h(t) * 0.1)(pluck(f(c[s % 3] + 24 + (s % 8 > 4 ? 12 : 0)), 0.07, 0.7)))
    for (const o of [0, 1, 2, 3]) {
      const k = sweep(150, 45, 0.1)
      yield* note(o % 2 ? 2 : 1, b * 4 + o, 0.24, (t) => k(t) * Math.exp(-t * 15) * 0.62)
      const h = band(5200, 11000)
      yield* note(1, b * 4 + o + 0.5, 0.07, (t) => h() * Math.exp(-t * 70) * 0.5)
      const h2 = band(6000, 11500)
      yield* note(2, b * 4 + o + 0.25, 0.05, (t) => h2() * Math.exp(-t * 90) * 0.34)
      const h3 = band(6000, 11500)
      yield* note(2, b * 4 + o + 0.75, 0.05, (t) => h3() * Math.exp(-t * 90) * 0.34)
    }
    for (const o of [1, 3]) {
      const s = band(700, 5200)
      yield* note(1, b * 4 + o, 0.2, (t) => s() * Math.exp(-t * 21) * 0.62 + Math.sin(t * 190 * TAU) * Math.exp(-t * 30) * 0.24)
    }
    if (b % 4 === 3) for (const o of [3.25, 3.5, 3.75]) {
      const k = sweep(300 - (o - 3) * 160, 80, 0.12)
      yield* note(2, b * 4 + o, 0.2, (t) => k(t) * Math.exp(-t * 13) * 0.42)
    }
  }
  for (const [o, m] of tune) yield* note(0, o, 0.62, ((h) => (t) => h(t) * 0.17)(pluck(f(m), 0.21, 0.5)))
  for (const [o, m] of tune) if (o % 4 < 2) yield* note(2, o, 0.45, ((h) => (t) => h(t) * 0.085)(pluck(f(m + 12), 0.15, 0.6)))
  return out
}
