// Procedural canvas textures.
import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, SRGBColorSpace } from 'three'
import { makeRng } from '../core/math.js'

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')]
}
function finish(c, repeat = true, aniso = 8) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = aniso
  return t
}

// Two by two checkers of bright grass with fine stud lines.
export function grassTexture() {
  const S = 512
  const [c, g] = canvas(S, S)
  const rnd = makeRng(4)
  const tones = [['#43ad4d', '#37974a'], ['#37974a', '#43ad4d']]
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++) {
      g.fillStyle = tones[y][x]
      g.fillRect((x * S) / 2, (y * S) / 2, S / 2, S / 2)
    }
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,160,.045)' : 'rgba(0,50,20,.05)'
    g.fillRect(rnd() * S, rnd() * S, 2, 3 + rnd() * 5)
  }
  const n = 16
  for (let i = 0; i < n; i++) {
    const p = (i * S) / n
    g.fillStyle = 'rgba(8,70,30,.16)'
    g.fillRect(p, 0, 2, S)
    g.fillRect(0, p, S, 2)
    g.fillStyle = 'rgba(200,255,170,.07)'
    g.fillRect(p + 2, 0, 1.5, S)
    g.fillRect(0, p + 2, S, 1.5)
  }
  return finish(c, true, 6)
}

export function dirtTexture() {
  const S = 512
  const [c, g] = canvas(S, S)
  const rnd = makeRng(9)
  g.fillStyle = '#7d5f45'
  g.fillRect(0, 0, S, S)
  const blob = (r, col) => {
    const x = rnd() * S
    const y = rnd() * S
    g.fillStyle = col
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -r || x + ox > S + r || y + oy < -r || y + oy > S + r) continue
      g.beginPath()
      g.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 7)
      g.fill()
    }
  }
  for (let i = 0; i < 160; i++) blob(14 + rnd() * 34, rnd() < 0.5 ? 'rgba(150,118,88,.10)' : 'rgba(70,48,34,.10)')
  for (let i = 0; i < 2600; i++) blob(1 + rnd() * 3.5, ['rgba(172,140,108,.35)', 'rgba(74,52,38,.35)', 'rgba(200,168,110,.25)'][(rnd() * 3) | 0])
  return finish(c)
}

// Greyscale plank grain; vertex colours supply the tint.
export function woodTexture() {
  const S = 256
  const [c, g] = canvas(S, S)
  const rnd = makeRng(21)
  g.fillStyle = '#e9e9e9'
  g.fillRect(0, 0, S, S)
  for (let i = 0; i < 90; i++) {
    const y = rnd() * S
    g.strokeStyle = rnd() < 0.6 ? `rgba(60,45,40,${0.08 + rnd() * 0.16})` : `rgba(255,255,255,${0.1 + rnd() * 0.2})`
    g.lineWidth = 1 + rnd() * 3
    g.beginPath()
    g.moveTo(0, y)
    g.bezierCurveTo(S * 0.3, y + (rnd() - 0.5) * 14, S * 0.7, y + (rnd() - 0.5) * 14, S, y)
    g.stroke()
  }
  for (let i = 0; i < 5; i++) {
    const x = rnd() * S
    const y = rnd() * S
    g.strokeStyle = 'rgba(50,35,30,.3)'
    g.lineWidth = 2
    for (let r = 2; r < 9; r += 3) g.beginPath(), g.ellipse(x, y, r * 2, r, 0, 0, 7), g.stroke()
  }
  return finish(c)
}

// Tileable value-noise cloud map (single channel, cheap to sample).
export function cloudTexture() {
  const S = 256
  const data = new Uint8Array(S * S)
  const acc = new Float32Array(S * S)
  let amp = 1
  let total = 0
  for (let o = 0, cells = 4; o < 6; o++, cells *= 2) {
    const rnd = makeRng(77 + o)
    const grid = Float32Array.from({ length: cells * cells }, rnd)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * cells
        const fy = (y / S) * cells
        const x0 = fx | 0
        const y0 = fy | 0
        let tx = fx - x0
        let ty = fy - y0
        tx = tx * tx * (3 - 2 * tx)
        ty = ty * ty * (3 - 2 * ty)
        const x1 = (x0 + 1) % cells
        const y1 = (y0 + 1) % cells
        const a = grid[x0 + y0 * cells] * (1 - tx) + grid[x1 + y0 * cells] * tx
        const b = grid[x0 + y1 * cells] * (1 - tx) + grid[x1 + y1 * cells] * tx
        acc[x + y * S] += (a * (1 - ty) + b * ty) * amp
      }
    total += amp
    amp *= 0.55
  }
  for (let i = 0; i < acc.length; i++) data[i] = (acc[i] / total) * 255
  const t = new DataTexture(data, S, S, RedFormat)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export function upgradesTexture(font) {
  const [c, g] = canvas(1024, 512)
  g.fillStyle = '#6b3a24'
  g.fillRect(0, 0, 1024, 512)
  g.fillStyle = 'rgba(0,0,0,.18)'
  for (let i = 1; i < 6; i++) g.fillRect(0, i * 86, 1024, 5)
  g.fillStyle = '#1d2233'
  g.beginPath()
  g.roundRect(34, 100, 956, 380, 34)
  g.fill()
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const text = (s, x, y, size, col = '#fff') => {
    g.font = `700 ${size}px ${font}, "Arial Black", sans-serif`
    g.lineJoin = 'round'
    g.lineWidth = size * 0.2
    g.strokeStyle = '#0d0f18'
    g.strokeText(s, x, y)
    g.fillStyle = col
    g.fillText(s, x, y)
  }
  text('Upgrades', 512, 52, 64)
  text('CLONE CAPACITY', 512, 158, 46, '#cfe0ff')
  text('Locked', 512, 246, 100)
  text('Coming in a later update', 512, 330, 34, '#aeb8d6')
  g.fillStyle = '#55607a'
  g.beginPath()
  g.roundRect(272, 368, 480, 88, 30)
  g.fill()
  text('LOCKED', 512, 414, 56)
  return finish(c, false)
}

export function noteTexture() {
  const [c, g] = canvas(128, 64)
  g.fillStyle = '#0d2b12'
  g.beginPath()
  g.roundRect(0, 0, 128, 64, 12)
  g.fill()
  g.fillStyle = '#35c04a'
  g.beginPath()
  g.roundRect(6, 6, 116, 52, 7)
  g.fill()
  g.strokeStyle = '#b9f5a8'
  g.lineWidth = 4
  g.strokeRect(15, 14, 98, 36)
  g.fillStyle = '#d6ffc4'
  g.beginPath()
  g.arc(64, 32, 16, 0, 7)
  g.fill()
  g.fillStyle = '#1b7a30'
  g.font = '700 27px Arial'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('$', 64, 34)
  return finish(c, false, 2)
}

// 4x2 atlas of particle sprites: puff, streak, star, sparkle, ring, blob, heart, glow.
export function spriteTexture() {
  const S = 64
  const [c, g] = canvas(S * 4, S * 2)
  const cell = (i, fn) => {
    g.save()
    g.translate((i % 4) * S + S / 2, ((i / 4) | 0) * S + S / 2)
    fn()
    g.restore()
  }
  const radial = (stops, r = 30) => {
    const q = g.createRadialGradient(0, 0, 0, 0, 0, r)
    for (const [t, a] of stops) q.addColorStop(t, `rgba(255,255,255,${a})`)
    g.fillStyle = q
    g.fillRect(-32, -32, 64, 64)
  }
  cell(0, () => radial([[0, 0.95], [0.55, 0.75], [1, 0]]))
  cell(1, () => {
    g.scale(1, 0.2)
    radial([[0, 1], [0.6, 0.9], [1, 0]], 30)
  })
  cell(2, () => {
    g.fillStyle = '#fff'
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2
      const r = i % 2 ? 12 : 27
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.fill()
  })
  cell(3, () => {
    g.fillStyle = '#fff'
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const r = i % 2 ? 5 : 29
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.fill()
  })
  cell(4, () => radial([[0, 0], [0.7, 0], [0.86, 1], [1, 0]], 31))
  cell(5, () => radial([[0, 1], [0.5, 0.7], [1, 0]], 31))
  cell(6, () => {
    g.fillStyle = '#fff'
    g.beginPath()
    g.roundRect(-8, -24, 16, 48, 4)
    g.roundRect(-24, -8, 48, 16, 4)
    g.fill()
  })
  cell(7, () => radial([[0, 0.9], [0.25, 0.4], [1, 0]], 31))
  const t = finish(c, false, 1)
  t.colorSpace = ''
  return t
}
