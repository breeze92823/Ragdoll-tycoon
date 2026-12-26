// World-space text, health bars, speech bubbles and damage numbers in a single draw call.
// All strings are painted into one atlas up front, so nothing is uploaded during play.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Vector3 } from 'three'
import { BASE_LEVELS, CLONE_TYPES, DAILY, FONT, GOLDEN, MUTATIONS, TEAMS } from '../config.js'
import { clamp, damp } from '../core/math.js'
import { Quads } from './quads.js'

export const SPEECH = [
  'Not my sword arm!', 'Was I... a good clone?', 'Tell my base... I fought well.', 'Five more minutes...', 'I regret nothing! Mostly.',
  'Is it nap time?', "It's just a flesh wound!", 'Somebody save my spot!', 'My knees! My lovely knees!', 'Ow. Ow. Ow. Ow.',
]
const SIZE = 1024
const HIGH = 1536
const ROW = 52
const tmp = new Vector3()

class Atlas {
  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = SIZE
    this.canvas.height = HIGH
    this.g = this.canvas.getContext('2d')
    this.map = new Map()
    this.x = 4
    this.y = 4
    this.texture = new CanvasTexture(this.canvas)
    this.texture.minFilter = LinearMipmapLinearFilter
    this.texture.magFilter = LinearFilter
    this.texture.anisotropy = 2
  }
  slot(key, w, paint) {
    if (this.map.has(key)) return
    if (this.x + w + 4 > SIZE) {
      this.x = 4
      this.y += ROW + 4
    }
    if (this.y + ROW > HIGH) return console.warn('label atlas full:', key)
    const g = this.g
    g.save()
    g.translate(this.x, this.y)
    paint(g)
    g.restore()
    this.map.set(key, { uv: [this.x / SIZE, 1 - (this.y + ROW) / HIGH, (this.x + w) / SIZE, 1 - this.y / HIGH], aspect: w / ROW })
    this.x += w + 4
  }
  // Room player names are painted over their team's slot, which is made wide enough up front.
  repaint(key, str, opts) {
    const s = this.map.get(key)
    if (!s) return
    const x = s.uv[0] * SIZE
    const y = (1 - s.uv[3]) * HIGH
    const w = s.aspect * ROW
    this.g.clearRect(x, y, w, ROW)
    this.map.delete(key)
    const at = [this.x, this.y]
    this.x = x
    this.y = y
    this.text(key, str, { ...opts, fit: w })
    ;[this.x, this.y] = at
    this.texture.needsUpdate = true
  }
  text(key, str, { size = 34, color = '#fff', outline = '#14141f', width = 9, italic = false, bubble = false, pad = 8, fit = 0 } = {}) {
    const g = this.g
    const font = `${italic ? 'italic ' : ''}700 ${size}px ${FONT}, "Arial Black", sans-serif`
    g.font = font
    const w = fit || Math.ceil(g.measureText(str).width) + pad * 2 + (italic ? 6 : 0) + (bubble ? 16 : 0)
    this.slot(key, w, (g) => {
      if (bubble) {
        g.fillStyle = 'rgba(16,18,26,.82)'
        g.beginPath()
        g.roundRect(0, 1, w, ROW - 10, 12)
        g.fill()
        g.beginPath()
        g.moveTo(w / 2 - 9, ROW - 10)
        g.lineTo(w / 2, ROW)
        g.lineTo(w / 2 + 9, ROW - 10)
        g.fill()
      }
      g.font = font
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      const y = bubble ? ROW / 2 - 3 : ROW / 2 + 2
      if (!bubble) {
        g.lineJoin = 'round'
        g.lineWidth = width
        g.strokeStyle = outline
        g.strokeText(str, w / 2, y, w - 8)
      }
      g.fillStyle = color
      g.fillText(str, w / 2, y, w - 8)
    })
  }
}

const WHITE = [1, 1, 1]
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)

export class Labels {
  constructor(scene) {
    const a = (this.atlas = new Atlas())
    a.slot('white', 12, (g) => {
      g.fillStyle = '#fff'
      g.fillRect(0, 0, 12, ROW)
    })
    a.slot('pill', ROW * 2, (g) => {
      g.fillStyle = '#fff'
      g.beginPath()
      g.roundRect(1, 1, ROW * 2 - 2, ROW - 2, 14)
      g.fill()
    })
    a.slot('revive', ROW, (g) => {
      g.fillStyle = '#10301b'
      g.beginPath()
      g.arc(ROW / 2, ROW / 2, 25, 0, 7)
      g.fill()
      g.fillStyle = '#37e66b'
      g.beginPath()
      g.arc(ROW / 2, ROW / 2, 21, 0, 7)
      g.fill()
      g.fillStyle = '#fff'
      g.fillRect(ROW / 2 - 5, 12, 10, 28)
      g.fillRect(12, ROW / 2 - 5, 28, 10)
    })
    for (let i = 0; i < 10; i++) a.text(`d${i}`, String(i), { size: 46, italic: true, width: 11, pad: 5, outline: '#1b1208' })
    a.text('base0', 'YOUR BASE', { size: 42, color: '#ffe01f', width: 11 })
    TEAMS.forEach((t, i) => {
      if (!i) return
      a.text(`base${i}`, `${t.name}'s Base`, { fit: 320 })
      a.text(`hero${i}`, t.name, { size: 30, color: t.color, fit: 240 })
    })
    a.text('machine', 'Clone Machine')
    a.text('free', 'FREE', { color: '#5dff7e' })
    a.text('capacity', 'CAPACITY', { size: 30 })
    for (const max of new Set(BASE_LEVELS.map((l) => l.capacity))) for (let c = 0; c <= max; c++) a.text(`cap${c}/${max}`, `${c} / ${max}`, { size: 44, width: 11 })
    for (const [k, t] of Object.entries(CLONE_TYPES)) {
      a.text(`type-${k}`, k === 'clone' ? 'Clone' : `${t.name} Clone`, { size: 32 })
      a.text(`name-${k}`, t.name, { size: 34 })
    }
    for (const [k, m] of Object.entries(MUTATIONS)) a.text(`mut-${k}`, m.name, { size: 34, color: m.color })
    a.text('type-', 'Empty', { size: 32, color: '#c3cbe0' })
    a.text('pick', 'PICK A CLONE', { size: 32, color: '#7ee8ff' })
    a.text('room', 'WAITING FOR ROOM', { size: 30, color: '#ffd27a' })
    a.text('blank', ' ', { size: 30 })
    a.text('cauldron', 'Mutation Cauldron')
    a.text('full', 'ARMY FULL', { size: 34, color: '#a9dcff' })
    for (const n of new Set(Object.values(CLONE_TYPES).map((t) => t.capacity))) a.text(`uses${n}`, `Uses ${n} capacity`, { size: 28 })
    a.text('uses0', ' ', { size: 28 })
    a.text('shielded', 'New player – protected', { size: 28, color: '#8fe9ff' })
    a.text('blocked', 'SAFE', { size: 30, color: '#ffe27a', italic: true })
    a.text('golden', 'GOLDEN BRAWLER', { color: '#ffd23a' })
    a.text('goldenPay', `$${GOLDEN.reward}`, { color: '#6dff74' })
    a.text('chest', 'DAILY CHEST', { color: '#ffd23a' })
    DAILY.chest.forEach((v, i) => a.text(`chest${i}`, `$${v.toLocaleString('en-US')}`, { color: '#6dff74' }))
    a.slot('crown', ROW, (g) => {
      g.beginPath()
      for (const [x, y] of [[8, 42], [4, 14], [16, 25], [26, 7], [36, 25], [48, 14], [44, 42]]) g.lineTo(x, y)
      g.closePath()
      g.lineJoin = 'round'
      g.lineWidth = 7
      g.strokeStyle = '#14141f'
      g.stroke()
      g.fillStyle = '#ffd23a'
      g.fill()
      g.fillStyle = '#ff4f6a'
      for (const [x, y] of [[15, 35], [26, 33], [37, 35]]) g.fillRect(x - 2.5, y - 2.5, 5, 5)
    })
    for (const n of [1, 2]) a.text(`star${n}`, '★'.repeat(n), { size: 38, color: '#ffd23a', width: 10 })
    SPEECH.forEach((s, i) => a.text(`say${i}`, s, { size: 28, bubble: true, pad: 12 }))
    a.texture.needsUpdate = true
    this.quads = new Quads(scene, a.texture, 420, { depthTest: false, order: 30 })
    this.white = this.shrink('white', 0.3)
    this.pill = a.map.get('pill').uv
    this.teamColors = TEAMS.map((t) => hex(t.color))

    this.items = [] // persistent labels
    this.rects = [] // screen rectangles taken this frame
    this.zones = [] // HUD rectangles to stay out of (CSS px)
    this.numbers = Array.from({ length: 26 }, () => ({ t: 9, n: 0, digits: [0, 0, 0] }))
    this.bubbles = Array.from({ length: 3 }, () => ({ t: 9 }))
    this.maxNumbers = 16
  }
  rename(team, name) {
    this.atlas.repaint(`base${team}`, `${name}'s Base`)
    this.atlas.repaint(`hero${team}`, name, { size: 30, color: TEAMS[team].color })
  }
  shrink(key, k) {
    const [a, b, c, d] = this.atlas.map.get(key).uv
    return [a + (c - a) * k, b + (d - b) * k, c - (c - a) * k, d - (d - b) * k]
  }

  // lines: [key, relative size, colour?]. Labels fade rather than overlap each other or the HUD.
  item(opts) {
    const it = { x: 0, y: 0, z: 0, px: 26, max: 60, min: 0, priority: 0, alpha: 0, show: true, lines: [], world: 0, ...opts }
    this.items.push(it)
    return it
  }

  number(x, y, z, value, crit) {
    let n = 0
    for (const q of this.numbers) if (q.t < 0.75) n++
    if (n >= this.maxNumbers) return
    const p = this.numbers.find((q) => q.t >= 0.75)
    if (!p) return
    p.t = 0
    // Neighbouring numbers take turns on five spots, so several hits at once stay readable.
    const spot = (this.spot = ((this.spot ?? 0) + 2) % 5)
    p.x = x
    p.y = y + 0.35 + (spot % 3) * 0.5
    p.z = z
    p.side = (spot - 2) * 0.62
    p.crit = crit
    p.n = value > 99 ? 3 : value > 9 ? 2 : 1
    p.digits[0] = value % 10
    p.digits[1] = ((value / 10) | 0) % 10
    p.digits[2] = ((value / 100) | 0) % 10
  }
  say(f, line) {
    const b = this.bubbles.find((q) => q.t > 2.6)
    if (!b) return
    b.t = 0
    b.f = f
    b.uid = f.uid
    b.key = `say${line % SPEECH.length}`
  }

  begin(camera, w, h) {
    this.camera = camera
    this.w = w
    this.h = h
    this.k = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h // world units per pixel at distance 1
    this.rects.length = 0
    this.ui = clamp(Math.min(w, h * 1.35) / 1000, 0.76, 1.15) // smaller text on small screens
    this.slim = w > h && h <= 520 ? clamp(h / 520, 0.6, 0.85) : 1 // fighters' bars on phones held sideways
  }
  depth(x, y, z) {
    tmp.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse)
    return -tmp.z
  }

  quad(key, x, y, z, height, ox, oy, a, c = WHITE) {
    const s = this.atlas.map.get(key)
    if (s) this.quads.add(x, y, z, height * s.aspect, height, s.uv, c[0], c[1], c[2], a, 0, 0, 0, ox, oy)
  }

  // A bar on the camera plane: dark back, coloured fill.
  bar(x, y, z, wPx, hPx, fill, c, a = 1, dyPx = 0) {
    const d = this.depth(x, y, z)
    if (d < 0.6) return
    const u = this.k * d * this.ui
    const w = wPx * u
    const h = hPx * u
    const oy = dyPx * u
    this.quads.add(x, y, z, w + 4 * u, h + 4 * u, this.white, 0.06, 0.06, 0.09, a * 0.85, 0, 0, 0, 0, oy)
    const f = clamp(fill, 0, 1)
    this.quads.add(x, y, z, w * f, h, this.white, c[0], c[1], c[2], a, 0, 0, 0, (-w * (1 - f)) / 2, oy)
  }
  // "Golden Boxer", from two words of the atlas.
  mutant(f, x, y, z, a) {
    const d = this.depth(x, y, z)
    if (d < 1) return
    const h = 25 * this.ui * this.k * d
    const m = this.atlas.map.get(`mut-${f.mut}`).aspect * h
    const n = this.atlas.map.get(`name-${f.type}`).aspect * h
    this.quad(`mut-${f.mut}`, x, y, z, h, -n / 2 + h * 0.12, 0, a)
    this.quad(`name-${f.type}`, x, y, z, h, m / 2 - h * 0.12, 0, a)
  }
  icon(key, x, y, z, px, dyPx, a = 1) {
    const d = this.depth(x, y, z)
    if (d < 0.6) return
    const u = this.k * d * this.ui
    this.quad(key, x, y, z, px * u, 0, dyPx * u, a)
  }

  hitsZone(x0, y0, x1, y1) {
    for (const r of this.zones) if (x0 < r.right && x1 > r.left && y0 < r.bottom && y1 > r.top) return true
    return false
  }

  end(dt) {
    // Persistent labels, most important first.
    this.items.sort(byPriority)
    let used = 0
    for (const it of this.items) {
      let want = 0
      const d = it.show ? this.depth(it.x, it.y, it.z) : -1
      let u = 0
      if (d > 1 && d < it.max && d > it.min) {
        // Text keeps a readable pixel size but shrinks a little with distance.
        const px = it.px * this.ui * clamp(1.25 - d / (it.max * 1.6), 0.55, 1.15)
        u = this.k * d * px
        if (it.world && u > it.world) u = it.world
        const ppx = u / (this.k * d)
        tmp.set(it.x, it.y, it.z).project(this.camera)
        const cx = (tmp.x * 0.5 + 0.5) * this.w
        const cy = (0.5 - tmp.y * 0.5) * this.h
        let hw = 0
        let hh = 0
        for (const l of it.lines) {
          hh += l[1] * ppx
          hw = Math.max(hw, (this.atlas.map.get(l[0])?.aspect ?? 1) * l[1] * ppx * 0.5)
        }
        const r = this.rects[used] ?? (this.rects[used] = [0, 0, 0, 0])
        r[0] = cx - hw
        r[1] = cy - hh
        r[2] = cx + hw
        r[3] = cy
        want = 1
        if (this.hitsZone(r[0], r[1], r[2], r[3])) want = 0
        for (let i = 0; want && i < used; i++) {
          const o = this.rects[i]
          if (r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]) want = 0
        }
        if (want) used++
        it.u = u
      }
      it.alpha += (want - it.alpha) * damp(want ? 9 : 16, dt)
      if (it.alpha < 0.02 || d < 0.6 || !it.u) continue
      const size = it.u
      let oy = 0
      for (let i = it.lines.length - 1; i >= 0; i--) {
        const l = it.lines[i]
        const h = l[1] * size
        this.quad(l[0], it.x, it.y, it.z, h, 0, oy + h / 2, it.alpha, l[2])
        oy += h * 0.94
      }
    }

    for (const b of this.bubbles) {
      b.t += dt
      if (b.t > 2.6 || !b.f.active || b.f.uid !== b.uid) {
        b.t = 9
        continue
      }
      const d = this.depth(b.f.x, 1.4, b.f.z)
      if (d < 1 || d > 26) continue
      const a = Math.min(1, b.t * 8, (2.6 - b.t) * 4)
      tmp.set(b.f.x, 1.5, b.f.z).project(this.camera)
      const cx = (tmp.x * 0.5 + 0.5) * this.w
      const cy = (0.5 - tmp.y * 0.5) * this.h
      if (this.hitsZone(cx - 90 * this.ui, cy - 40, cx + 90 * this.ui, cy)) continue
      this.quad(b.key, b.f.x, 1.5, b.f.z, 34 * this.ui * this.k * d, 0, 20 * this.ui * this.k * d, a)
    }

    for (const p of this.numbers) {
      if (p.t >= 0.75) continue
      p.t += dt
      const d = this.depth(p.x, p.y, p.z)
      if (d < 1 || p.t >= 0.75) continue
      const pop = p.t < 0.09 ? 0.5 + (p.t / 0.09) * 0.85 : 1 + Math.max(0, 0.35 - (p.t - 0.09) * 3)
      const u = clamp((p.crit ? 58 : 44) * this.ui * this.k * d, 0.25, 1.5) * pop
      const a = clamp((0.75 - p.t) * 4.5, 0, 1)
      const y = p.y + p.t * 1.5
      for (let i = 0; i < p.n; i++) this.quad(`d${p.digits[p.n - 1 - i]}`, p.x, y, p.z, u, p.side * u + (i - (p.n - 1) / 2) * u * 0.52, 0, a, p.crit ? CRIT : GOLD)
    }
    this.quads.flush()
  }
}
const GOLD = [1, 0.86, 0.3]
const CRIT = [1, 0.5, 0.16]
const byPriority = (a, b) => b.priority - a.priority
