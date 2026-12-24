// The camera's line-of-sight test, answered from the map shapes the simulation uses.
import { WORLD } from './config.js'
import { levelOf } from './sim/base.js'
import { BOARD_SEG, FENCES, hillHeight, localU, localV, nearestBase } from './sim/layout.js'

const GATE = [-WORLD.gateHalf, WORLD.halfD, WORLD.gateHalf, WORLD.halfD]
let sim = null
export const bindMap = (s) => (sim = s)

let u = 0, v = 0, du = 0, dv = 0, y0 = 0, dy = 0, best = 1
function wall(s, height, pad) {
  const wu = s[2] - s[0]
  const wv = s[3] - s[1]
  const det = du * wv - dv * wu
  if (Math.abs(det) < 1e-9) return
  const t = ((s[0] - u) * wv - (s[1] - v) * wu) / det
  const k = ((s[0] - u) * dv - (s[1] - v) * du) / det
  if (t <= 0 || k < -0.02 || k > 1.02) return
  const near = t - pad
  if (near < best && t < 1 + pad && y0 + dy * t < height) best = Math.max(0, near)
}

// First solid between two points as a 0..1 fraction of the segment (1 = clear).
export function segmentClear(ax, ay, az, bx, by, bz) {
  if (!sim) return 1
  const len = Math.hypot(bx - ax, by - ay, bz - az)
  if (len < 1e-4) return 1
  const pad = 0.4 / len
  best = 1
  y0 = ay
  dy = by - ay
  if (by < 0.35) best = Math.min(1, (ay - 0.35) / (ay - by))
  const first = nearestBase(ax, az)
  const second = nearestBase(bx, bz)
  for (let i = 0; i < 2; i++) {
    const b = i ? second : first
    if (i && second === first) break
    u = localU(b, ax, az)
    v = localV(b, ax, az)
    du = localU(b, bx, bz) - u
    dv = localV(b, bx, bz) - v
    for (const s of FENCES) wall(s, levelOf(sim.teams[b.index]).wall + 0.45, pad)
    const g = sim.gates[b.index]
    if (!g.want || g.p < 1) wall(GATE, 2.1, pad)
    wall(BOARD_SEG, 4.3, pad)
    for (const m of sim.blocks[b.index]) {
      if (!m.h) continue
      const ou = u - m.u
      const ov = v - m.v
      const A = du * du + dv * dv
      const B = ou * du + ov * dv
      const C = ou * ou + ov * ov - 1.8 ** 2
      const q = B * B - A * C
      if (A > 1e-6 && q > 0 && C > 0) {
        const t = (-B - Math.sqrt(q)) / A
        if (t > 0 && t < best && y0 + dy * t < m.h) best = t
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const ground = hillHeight(Math.hypot(ax + (bx - ax) * best, az + (bz - az) * best)) + 0.5
    if (ay + (by - ay) * best >= ground) break
    best *= 0.85
  }
  return best
}
