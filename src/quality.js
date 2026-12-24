// Graphics presets plus automatic adjustment. Resolution drops first, then shadows and
// particles; nothing that affects play is ever touched.
import { COARSE_POINTER, MOBILE_DPR, QUALITY } from './config.js'

const ORDER = ['low', 'medium', 'high']

export class Quality {
  constructor(setting, apply) {
    this.apply = apply
    this.scale = 1
    this.avg = 16
    this.bad = 0
    this.good = 0
    this.hold = 4 // let start-up settle before judging
    this.set(setting)
  }
  set(setting) {
    this.auto = setting === 'auto'
    this.level = this.auto ? (COARSE_POINTER ? 'medium' : 'high') : setting
    this.scale = 1
    this.ceiling = 1
    this.hold = 3
    this.push()
  }
  push() {
    // Turning shadows off recompiles every shader (a visible freeze), so automatic Low keeps a
    // small shadow map; choosing Low by hand really removes them.
    const p = this.auto && this.level === 'low' ? { ...QUALITY.low, shadows: 512 } : QUALITY[this.level]
    let dpr = Math.min(window.devicePixelRatio || 1, p.dpr)
    if (COARSE_POINTER) dpr = Math.min(dpr, MOBILE_DPR)
    this.dpr = Math.max(0.6, dpr * this.scale)
    this.apply(p, this.dpr)
  }
  // Called with the real time between frames.
  // `cpu` is our own share of it: when that is the limit, fewer pixels would not help.
  frame(ms, cpu = 0) {
    this.cpu = cpu
    if (ms > 250) return // tab switch
    this.avg += (Math.min(ms, 45) - this.avg) * 0.04 // one hiccup must not lower the quality
    if (!this.auto) return
    if (this.hold > 0) {
      this.hold -= ms / 1000
      return
    }
    if (this.avg > 19.5) {
      this.bad += ms
      this.good = 0
    } else if (this.avg < 17.4) {
      this.good += ms
      this.bad = Math.max(0, this.bad - ms)
    }
    if (this.bad > 1500) this.step(-1)
    else if (this.good > 20000 && this.scale < this.ceiling) this.step(1)
    else if (this.good > 60000 && this.ceiling < 1) {
      // A long smooth stretch: the dip was probably heat, so allow another try.
      this.ceiling = Math.min(1, this.ceiling + 0.1)
    }
  }
  step(dir) {
    this.bad = this.good = 0
    this.hold = 1.5
    if (dir > 0) {
      this.scale = Math.min(this.ceiling, this.scale + 0.1)
      return this.push()
    }
    if (this.scale > 0.72 && this.cpu < 11) {
      this.scale -= 0.14
      this.ceiling = Math.max(0.7, this.scale) // do not bounce back to a level that failed
    } else {
      const i = ORDER.indexOf(this.level)
      if (i === 0) return
      this.level = ORDER[i - 1]
      if (this.cpu < 11) this.scale = this.ceiling = 0.9
    }
    this.push()
  }
}
