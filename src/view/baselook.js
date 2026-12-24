// How a base looks at each level: fence or walls, corner posts and towers, and the floor. Everything
// is boxes in one vertex-coloured geometry per base, so all levels share one material. The lines the
// walls stand on never move, so collision, the gate and the paths are the same at every level.
import { TEAMS, WORLD } from '../config.js'
import { worldX, worldZ } from '../sim/layout.js'
import { makeRng } from '../core/math.js'

const { halfW: W, halfD: D, gateHalf: G } = WORLD
export const OUTLINE = '#ffcf1f'
const POST = '#5d3026'
const POST2 = '#6e3b2c'
const CAP = '#7a4430'
const GOLD = '#ffc62e'
const IRON = '#2d3248'

// The five straight runs between the corners and the gate: [u0, v0, u1, v1].
const RUNS = [[-W, -D, W, -D], [-W, -D, -W, D], [W, -D, W, D], [-W, D, -G - 0.3, D], [G + 0.3, D, W, D]]
const CORNERS = [[-W, -D], [W, -D], [-W, D], [W, D]]
const GATE_POSTS = [-1, 1].map((s) => s * (G + 0.32))

// Steps along every run in pieces of about `size`: fn(x, z, yaw, length, run, index, count).
function along(b, size, fn) {
  RUNS.forEach(([u0, v0, u1, v1], run) => {
    const ax = worldX(b, u0, v0), az = worldZ(b, u0, v0), bx = worldX(b, u1, v1), bz = worldZ(b, u1, v1)
    const len = Math.hypot(u1 - u0, v1 - v0)
    const n = Math.max(1, Math.round(len / size))
    const yaw = -Math.atan2(bz - az, bx - ax)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      fn(ax + (bx - ax) * t, az + (bz - az) * t, yaw, len / n, run, i, n)
    }
  })
}

// p: { b, B, grow, flat, rnd, team, torches }. `flat` colours the outline hull of the own base.
const LOOKS = {
  camp(p) {
    const { b, B, grow, flat, rnd } = p
    along(b, 2.05, (x, z, yaw, len, run, i) => {
      const c = Math.cos(yaw), s = Math.sin(yaw)
      if (i) {
        const px = x - (c * len) / 2, pz = z + (s * len) / 2
        B.box(px, 0.71, pz, 0.3, 1.52, 0.3, yaw, flat ?? (i % 2 ? POST : POST2), { grow })
        B.cap(px, 1.4, pz, 0.4, 0.19, yaw, flat ?? CAP, grow)
      }
      for (let k = 0; k < 3; k++) B.box(x, 0.34 + k * 0.38, z, len, 0.2, 0.1, yaw, flat ?? (rnd() < 0.5 ? '#b8662f' : '#a85a2b'), { roll: (rnd() - 0.5) * 0.024, grow })
    })
    for (const [u, v] of CORNERS) {
      B.box(worldX(b, u, v), 0.9, worldZ(b, u, v), 0.5, 1.9, 0.5, b.yaw, flat ?? POST, { grow })
      B.cap(worldX(b, u, v), 1.78, worldZ(b, u, v), 0.67, 0.31, b.yaw, flat ?? CAP, grow)
    }
    gatePosts(p, 0.66, 2.4, (x, z) => {
      B.box(x, 0.16, z, 0.82, 0.32, 0.82, b.yaw, flat ?? '#4b261f', { grow })
      B.cap(x, 2.33, z, 0.95, 0.5, b.yaw, flat ?? CAP, grow)
    })
  },

  outpost(p) {
    const { b, B, grow, flat, rnd } = p
    const woods = ['#b0602f', '#a4552a', '#bb6b36', '#984d27']
    along(b, 0.46, (x, z, yaw, len) => {
      const h = 1.42 + rnd() * 0.3
      B.box(x, h / 2, z, len * 0.94, h, 0.2, yaw, flat ?? woods[(rnd() * 4) | 0], { grow, noBottom: true })
      B.cap(x, h, z, len * 0.94, 0.36, yaw, flat ?? '#c98048', grow, 0.45)
    })
    if (!flat) along(b, 6.5, (x, z, yaw, len) => {
      for (const y of [0.5, 1.12]) B.box(x, y, z, len, 0.15, 0.32, yaw, POST2, { noBottom: true })
    })
    for (const [u, v] of CORNERS) {
      const x = worldX(b, u, v), z = worldZ(b, u, v)
      B.box(x, 1.1, z, 0.62, 2.2, 0.62, b.yaw, flat ?? POST, { grow })
      B.cap(x, 2.2, z, 0.66, 0.7, b.yaw, flat ?? '#c98048', grow)
    }
    gatePosts(p, 0.7, 2.7, (x, z) => {
      B.cap(x, 2.7, z, 0.76, 0.8, b.yaw, flat ?? '#c98048', grow)
      if (!flat) for (const y of [0.5, 2.2]) B.box(x, y, z, 0.8, 0.18, 0.8, b.yaw, IRON)
    })
  },

  fort(p) {
    const { b, B, grow, flat, rnd, team } = p
    const stone = ['#9aa0ae', '#8d93a3', '#a5abb8', '#848a9b']
    for (let row = 0; row < 2; row++) along(b, 1.5, (x, z, yaw, len) => B.box(x, 0.24 + row * 0.47, z, len - 0.03, 0.45, 0.46 - row * 0.05, yaw, flat ?? stone[(rnd() * 4) | 0], { grow, plain: true, noBottom: true }))
    along(b, 2.6, (x, z, yaw, len, run, i) => {
      for (let k = 0; k < 3; k++) B.box(x, 1.07 + k * 0.27, z, len, 0.25, 0.26, yaw, flat ?? (rnd() < 0.5 ? '#9a5630' : '#8a4a29'), { grow, noBottom: true })
      if (!i) return
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const px = x - (c * len) / 2, pz = z + (s * len) / 2
      B.box(px, 1.1, pz, 0.34, 2.2, 0.56, yaw, flat ?? POST, { grow, noBottom: true })
      B.cap(px, 2.2, pz, 0.46, 0.26, yaw, flat ?? CAP, grow)
    })
    for (const [u, v] of CORNERS) {
      const x = worldX(b, u, v), z = worldZ(b, u, v)
      B.box(x, 0.6, z, 0.92, 1.2, 0.92, b.yaw, flat ?? stone[1], { grow, plain: true })
      B.box(x, 2.15, z, 0.52, 2.0, 0.52, b.yaw, flat ?? POST, { grow })
      B.cap(x, 3.15, z, 0.8, 0.45, b.yaw, flat ?? CAP, grow)
      if (!flat) banner(p, u - Math.sign(u) * 0.3, v - Math.sign(v) * 0.3, 2.95, 0.62, 1.25, team)
    }
    gatePosts(p, 0.86, 1.5, (x, z, u) => {
      B.box(x, 2.1, z, 0.6, 1.3, 0.6, b.yaw, flat ?? POST, { grow })
      B.cap(x, 2.75, z, 0.95, 0.5, b.yaw, flat ?? CAP, grow)
      if (!flat) banner(p, u, D + 0.36, 2.6, 0.5, 1.05, team, true)
    }, stone[1])
  },

  fortress(p) {
    const { b, B, grow, flat, rnd, team, torches } = p
    const stone = ['#4c5168', '#444960', '#555b74', '#3e4358']
    for (let row = 0; row < 3; row++) along(b, 1.7 + (row % 2) * 0.35, (x, z, yaw, len) => B.box(x, 0.28 + row * 0.53, z, len - 0.03, 0.51, 0.5, yaw, flat ?? stone[(rnd() * 4) | 0], { grow, plain: true, noBottom: true }))
    along(b, 6.5, (x, z, yaw, len) => B.box(x, 1.67, z, len, 0.13, 0.58, yaw, flat ?? team, { grow, plain: true }))
    along(b, 1.3, (x, z, yaw, len) => B.box(x, 1.95, z, len * 0.56, 0.44, 0.5, yaw, flat ?? stone[2], { grow, plain: true, noBottom: true }))
    CORNERS.forEach(([cu, cv]) => {
      const u = cu + Math.sign(cu) * 0.3, v = cv + Math.sign(cv) * 0.3
      const x = worldX(b, u, v), z = worldZ(b, u, v)
      B.box(x, 1.75, z, 1.34, 3.5, 1.34, b.yaw, flat ?? stone[1], { grow, plain: true })
      B.box(x, 3.6, z, 1.62, 0.34, 1.62, b.yaw, flat ?? stone[3], { grow, plain: true })
      if (flat) return
      B.box(x, 3.38, z, 1.48, 0.14, 1.48, b.yaw, GOLD, { plain: true })
      B.box(x, 0.12, z, 1.5, 0.24, 1.5, b.yaw, stone[3], { plain: true })
      for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(worldX(b, u + du * 0.6, v + dv * 0.6), 3.98, worldZ(b, u + du * 0.6, v + dv * 0.6), 0.4, 0.42, 0.4, b.yaw, stone[2], { plain: true })
      B.cap(x, 3.77, z, 0.9, 1.1, b.yaw, team)
      banner(p, u, v - Math.sign(cv) * 0.72, 3.15, 0.66, 1.5, team, true)
      torch(p, u - Math.sign(cu) * 0.86, v, 2.1)
    })
    gatePosts(p, 0.95, 2.9, (x, z, u) => {
      B.box(x, 3.0, z, 1.16, 0.3, 1.16, b.yaw, flat ?? stone[3], { grow, plain: true })
      B.cap(x, 3.15, z, 0.9, 0.7, b.yaw, flat ?? GOLD, grow)
      if (flat) return
      B.box(x, 2.78, z, 1.06, 0.13, 1.06, b.yaw, GOLD, { plain: true })
      for (const s of [-1, 1]) torch(p, u, D + s * 0.62, 1.9)
    }, stone[1])
    if (!flat) for (const v of [-D * 0.4, D * 0.4]) for (const s of [-1, 1]) torch(p, s * (W - 0.4), v, 1.35)
  },
}

function gatePosts({ b, B, grow, flat }, w, h, more, stone = '') {
  for (const u of GATE_POSTS) {
    const x = worldX(b, u, D), z = worldZ(b, u, D)
    B.box(x, h / 2 - 0.02, z, w, h, w, b.yaw, flat ?? (stone || POST), { grow, plain: !!stone })
    more(x, z, u)
  }
}
// Hangs from y, facing the gate direction (front) or turned across a corner.
function banner({ b, B }, u, v, y, w, h, color, front = false) {
  const x = worldX(b, u, v), z = worldZ(b, u, v)
  const yaw = front ? b.yaw : Math.atan2(b.cx - x, b.cz - z)
  B.box(x, y, z, w + 0.16, 0.08, 0.08, yaw, GOLD, { plain: true })
  B.box(x, y - h / 2, z, w, h, 0.05, yaw, color, { plain: true })
  B.box(x, y - h * 0.42, z, w * 0.42, w * 0.42, 0.07, yaw, '#ffffff', { roll: Math.PI / 4, plain: true })
}
function torch({ b, B, torches }, u, v, y) {
  const x = worldX(b, u, v), z = worldZ(b, u, v)
  B.box(x, y - 0.2, z, 0.1, 0.5, 0.1, b.yaw, POST)
  B.box(x, y + 0.08, z, 0.22, 0.14, 0.22, b.yaw, IRON, { plain: true })
  torches.push([x, y + 0.3, z])
}

// Fence or walls of one base. grow > 0 builds the outline hull. Returns the torch flames.
export function buildWalls(b, B, look, grow = 0) {
  const torches = []
  ;(LOOKS[look] ?? LOOKS.camp)({ b, B, grow, flat: grow > 0 ? OUTLINE : null, rnd: makeRng(b.index + 40), team: TEAMS[b.index].color, torches })
  return torches
}

// The floor is a T: the stem runs from the gate, the bar crosses the back, under the machines.
const STEM = [-2.2, -5.2, 2.2, D + 1.6]
const BAR = [-8, -12.2, 8, -5.2]
const EDGE = 0.32
const RIM = { camp: '#7f6f66', outpost: '#5d3520', fort: '#5f6475', fortress: '#2b2e40' }

// dirt: quads for the dirt texture. solid: planks and slabs on the shared wood material.
export function buildFloor(b, look, dirt, solid) {
  const quad = (B, [u0, v0, u1, v1], y, col, uv) => {
    const at = (u, v) => [worldX(b, u, v), y, worldZ(b, u, v)]
    B.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), 0, 1, 0, col)
    const n = B.u.length
    ;[[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], i) => {
      const [s, t] = uv(u, v)
      B.u[n - 8 + i * 2] = s
      B.u[n - 7 + i * 2] = t
    })
  }
  const earth = (u, v) => [u * 0.2, v * 0.2]
  const wide = ([u0, v0, u1, v1], e, top = e) => [u0 - e, v0 - e, u1 + e, v1 + top]
  // The own base's floor has the yellow line around it.
  if (b.index === 0) for (const r of [wide(STEM, EDGE + 0.07, 0), wide(BAR, EDGE + 0.07)]) quad(dirt, r, 0.006, '#ffe04a', earth)
  const rim = RIM[look] ?? RIM.camp
  for (const r of [wide(STEM, EDGE, 0), wide(BAR, EDGE)]) quad(dirt, r, 0.012, rim, earth)
  if (look === 'camp') {
    for (const r of [STEM, BAR]) quad(dirt, r, 0.02, '#ffffff', earth)
    return
  }
  const rnd = makeRng(b.index + 7)
  if (look === 'outpost') {
    const tones = ['#c07a45', '#b36d3b', '#cb8650', '#a96435']
    for (const [u0, v0, u1, v1] of [STEM, BAR]) {
      const n = Math.round((v1 - v0) / 0.52)
      for (let i = 0; i < n; i++) {
        const a = v0 + ((v1 - v0) * i) / n
        const c = v0 + ((v1 - v0) * (i + 1)) / n - 0.035
        for (let u = u0; u < u1 - 0.01; ) {
          let end = u + 2.2 + rnd() * 2.4
          if (u1 - end < 1.2) end = u1
          const off = rnd()
          quad(solid, [u, a, end - 0.03, c], 0.02, tones[(rnd() * 4) | 0], (x, y) => [x * 0.5 + off, y * 0.9 + off])
          u = end
        }
      }
    }
    return
  }
  const tones = look === 'fort' ? ['#9da3b1', '#9299a8', '#a8aebb', '#8a90a0'] : ['#5a607a', '#52576f', '#636a86', '#4b5067']
  for (const [u0, v0, u1, v1] of [STEM, BAR]) {
    const nu = Math.round((u1 - u0) / 1.15)
    const nv = Math.round((v1 - v0) / 1.15)
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const su = (u1 - u0) / nu, sv = (v1 - v0) / nv
      quad(solid, [u0 + su * i + 0.03, v0 + sv * j + 0.03, u0 + su * (i + 1) - 0.03, v0 + sv * (j + 1) - 0.03], 0.02, look === 'fortress' && rnd() < 0.035 ? '#8d7a3f' : tones[(rnd() * 4) | 0], () => PLAIN_UV)
    }
  }
}
export const PLAIN_UV = [0.01, 0.99] // a spot of the wood texture without grain
