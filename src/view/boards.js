// Everything written on wood or on the ground of a base: the player's own Base Evolution board (with
// its button), the rivals' boards, the cauldrons' signs and the TEAM pads. Two textures; a panel is
// painted again only when what it says has changed.
import { BufferGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three'
import { BASE_LEVELS, CLONE_TYPES, FONT, TEAMS, WORLD } from '../config.js'
import { checkEvolve, levelOf, MAX_LEVEL } from '../sim/base.js'
import { BASES, worldX, worldZ } from '../sim/layout.js'
import { Builder } from './builder.js'

const W = 1024
const H = 512
const WIDE = 4.76 // m, the face of a board
const TALL = 2.38
const LOW = 0.86 // m, its lower edge
const BUTTON = [140, 344, 884, 474] // px on the board
const SIZE = 1024 // the shared texture: four boards, the mutation signs, TEAM
const SIGN_W = SIZE / Math.max(4, BASE_LEVELS.length)
const ink = new Vector3()

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return [t, c.getContext('2d')]
}
function text(g, s, x, y, size, color = '#fff', align = 'center', max = 900) {
  g.font = `700 ${size}px ${FONT}, "Arial Black", sans-serif`
  g.textAlign = align
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.lineWidth = size * 0.2
  g.strokeStyle = '#0d0f18'
  g.strokeText(s, x, y, max)
  g.fillStyle = color
  g.fillText(s, x, y, max)
}
// Pieces of different colours as one centred line.
function line(g, parts, y, size, gap = 14) {
  g.font = `700 ${size}px ${FONT}, "Arial Black", sans-serif`
  const widths = parts.map(([s]) => g.measureText(s).width)
  const total = widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1)
  const k = Math.min(1, 880 / total)
  let x = W / 2 - (total * k) / 2
  parts.forEach(([s, color], i) => {
    text(g, s, x, y, size * k, color, 'left')
    x += (widths[i] + gap) * k
  })
}
function plate(g, x, y, w, h, r, color) {
  g.fillStyle = color
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}
function wood(g, w, h) {
  g.fillStyle = '#b06a34'
  g.fillRect(0, 0, w, h)
  g.fillStyle = 'rgba(60,25,8,.28)'
  for (let i = 1; i < 6; i++) g.fillRect(0, (i * h) / 6, w, 4)
}

export class Boards {
  // frames: [{ cx, cz, yaw }] where each base's board stands.
  constructor(scene, sim, frames) {
    this.sim = sim
    this.frames = frames
    this.wait = 0
    this.key = ''
    ;[this.ownTexture, this.own] = canvas(W, H)
    const B = new Builder()
    this.face(B, 0, [0, 0, 1, 1])
    scene.add(new Mesh(B.geometry(), new MeshBasicMaterial({ map: this.ownTexture })))
    ;[this.texture, this.g] = canvas(SIZE, SIZE)
    this.levels = BASES.map(() => -1)
    this.paintFixed()
    this.mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ map: this.texture, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
    this.layout = ''
  }

  face(B, i, uv) {
    const f = this.frames[i]
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
    const at = (x, y) => [f.cx + c * x + s * 0.1, y, f.cz - s * x + c * 0.1]
    B.quad(at(-WIDE / 2, LOW), at(WIDE / 2, LOW), at(WIDE / 2, LOW + TALL), at(-WIDE / 2, LOW + TALL), s, 0, c, '#ffffff', uv)
  }

  paintFixed() {
    const { g } = this
    BASE_LEVELS.forEach((l, i) => {
      g.save()
      g.translate(i * SIGN_W, 514)
      g.fillStyle = '#151a2e'
      g.fillRect(0, 0, SIGN_W, 124)
      text(g, `${Math.round(l.mutation * 100)}%`, SIGN_W / 2, 48, 70, '#eaa6ff')
      text(g, 'MUTATION CHANCE', SIGN_W / 2, 101, 25, '#ffffff', 'center', SIGN_W - 20)
      g.restore()
    })
    g.fillStyle = '#17b84a'
    g.fillRect(0, 642, 256, 256)
    g.strokeStyle = '#8dffae'
    g.lineWidth = 16
    g.strokeRect(8, 650, 240, 240)
    text(g, 'TEAM', 128, 772, 82, '#ffffff', 'center', 214)
  }

  // Rivals' boards, signs and pads: new geometry when something was built, new paint on a new level.
  updateShared() {
    const { sim } = this
    let layout = ''
    for (let i = 0; i < BASES.length; i++) {
      const t = sim.teams[i]
      if (i && this.levels[i] !== t.level) {
        this.levels[i] = t.level
        this.paintRival(i, t.level)
      }
      layout += `${t.cauldron ? t.level : '-'}${sim.machines[i].map((m) => +m.built).join('')}`
    }
    if (layout === this.layout) return
    this.layout = layout
    const B = new Builder()
    for (const b of BASES) {
      const i = b.index
      const t = sim.teams[i]
      if (i) {
        const x = ((i - 1) % 2) / 2
        const y = i > 2 ? 0.5 : 0.75
        this.face(B, i, [x, y, x + 0.5, y + 0.25])
      }
      const at = (u, v, y) => [worldX(b, u, v), y, worldZ(b, u, v)]
      if (t.cauldron) {
        const { u, v } = WORLD.cauldron
        const x = t.level * SIGN_W
        const uv = [x / SIZE, 1 - 638 / SIZE, (x + SIGN_W) / SIZE, 1 - 514 / SIZE]
        const [w, back] = [1.02, u - 1.32]
        B.quad(at(back, v - w, 1.98), at(back, v + w, 1.98), at(back, v + w, 2.98), at(back, v - w, 2.98), b.rx, 0, b.rz, '#ffffff', uv)
      }
      const { dv, half } = WORLD.teamPad
      sim.machines[i].forEach((m, s) => {
        if (!m.built) return
        const { u, v } = WORLD.machines[s]
        // Read by someone facing the machine.
        B.quad(at(u + half, v + dv + half, 0.03), at(u - half, v + dv + half, 0.03), at(u - half, v + dv - half, 0.03), at(u + half, v + dv - half, 0.03), 0, 1, 0, '#ffffff', [2 / SIZE, 1 - 896 / SIZE, 254 / SIZE, 1 - 644 / SIZE])
      })
    }
    this.mesh.geometry.dispose()
    this.mesh.geometry = B.geometry()
  }
  paintRival(i, level) {
    const { g } = this
    g.save()
    g.translate(((i - 1) % 2) * 512, i > 2 ? 256 : 0)
    g.scale(0.5, 0.5)
    wood(g, W, H)
    text(g, 'Base Evolution', W / 2, 54, 66)
    plate(g, 40, 104, 944, 376, 34, '#1a1d2c')
    text(g, BASE_LEVELS[level].name.toUpperCase(), W / 2, 238, 150, TEAMS[i].color)
    text(g, level === MAX_LEVEL ? 'MAX LEVEL' : `LEVEL ${level}`, W / 2, 396, 80, '#ffd23a')
    g.restore()
    this.texture.needsUpdate = true
  }

  // The own board. `near`: close enough to read, so the cash bar is worth keeping up to date.
  updateOwn(dt, near) {
    this.wait -= dt
    const { sim } = this
    const t = sim.teams[0]
    const no = checkEvolve(sim, 0)
    const state = `${t.level}/${no}`
    const key = `${state}/${no === 'cash' ? t.cash : ''}`
    if (key === this.key || (state === this.state && (!near || this.wait > 0))) return
    this.key = key
    this.state = state
    this.wait = 0.25
    this.paintOwn(t, no)
  }
  paintOwn(t, no) {
    const g = this.own
    const next = BASE_LEVELS[t.level + 1]
    wood(g, W, H)
    text(g, 'Base Evolution', W / 2, 52, 66)
    plate(g, 40, 100, 944, 392, 34, '#1a1d2c')
    if (next) {
      const now = levelOf(t)
      line(g, [[String(t.level), '#ffffff'], ['➜', '#ffb91f'], [String(t.level + 1), '#ffd23a']], 156, 88, 26)
      line(g, [['Unlocks', '#ffc62e'], [`${next.unlocks.map((k) => CLONE_TYPES[k].name).join(' + ')} clones`, '#ffffff']], 232, 46)
      const extra = [next.machines > now.machines && `Machine ${next.machines}`, next.capacity > now.capacity && `Capacity ${next.capacity}`, next.killBonus > now.killBonus && `+$${next.killBonus} every kill`, next.mutation > now.mutation && `${Math.round(next.mutation * 100)}% mutations`]
      text(g, extra.filter(Boolean).join('  ·  '), W / 2, 281, 31, '#e3e6f2')
      const k = next.cost ? Math.min(1, t.cash / next.cost) : 1
      const label = no === 'cash' ? `$${t.cash.toLocaleString('en-US')}` : no === 'early' ? 'LOCKED' : 'READY'
      plate(g, 140, 314, 560, 14, 7, '#3a4058')
      if (k > 0.02) plate(g, 140, 314, 560 * k, 14, 7, no === 'cash' ? '#ffb02e' : '#2fe06a')
      text(g, label, 884, 320, 30, no === 'cash' ? '#ffcf6b' : '#5dff8a', 'right', 170)
    } else {
      text(g, levelOf(t).name.toUpperCase(), W / 2, 196, 118, '#ffd23a')
      text(g, 'Your base is fully evolved!', W / 2, 294, 40, '#e3e6f2')
    }
    const [x0, y0, x1, y1] = BUTTON
    const ready = !no
    plate(g, x0 - 6, y0 - 4, x1 - x0 + 12, y1 - y0 + 14, 36, ready ? '#0f8a3c' : '#262b3d')
    plate(g, x0, y0, x1 - x0, y1 - y0, 32, ready ? '#25cf5f' : no === 'cash' ? '#a8383a' : '#4a5168')
    const caption = no === 'max' ? 'MAX LEVEL' : no === 'early' ? 'LOCKED' : `EVOLVE  ${next.cost ? `$${next.cost.toLocaleString('en-US')}` : 'FREE'}`
    text(g, caption, W / 2, (y0 + y1) / 2 + 3, 66, ready ? '#ffffff' : '#e0d5d8', 'center', 700)
    this.ownTexture.needsUpdate = true
  }

  // Does a click or tap at these screen coordinates (-1..1) land on the button?
  hit(camera, nx, ny) {
    const f = this.frames[0]
    ink.set(nx, ny, 0.5).unproject(camera).sub(camera.position)
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw)
    const facing = ink.x * s + ink.z * c
    if (facing >= -1e-4) return false // seen from behind
    const p = camera.position
    const t = ((f.cx + s * 0.1 - p.x) * s + (f.cz + c * 0.1 - p.z) * c) / facing
    if (t <= 0) return false
    const x = (p.x + ink.x * t - f.cx) * c - (p.z + ink.z * t - f.cz) * s
    const px = (x / WIDE + 0.5) * W
    const py = (1 - (p.y + ink.y * t - LOW) / TALL) * H
    return px > BUTTON[0] - 12 && px < BUTTON[2] + 12 && py > BUTTON[1] - 12 && py < BUTTON[3] + 16
  }
}
