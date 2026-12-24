// Collects boxes, prisms and quads into one merged, vertex-coloured geometry.
import { PLAIN_UV } from './baselook.js'
import { BufferAttribute, BufferGeometry, Color } from 'three'

const c = new Color()
const FACES = [
  // normal, then 4 corners (sign x, y, z), counter-clockwise from outside
  [1, 0, 0, [1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [-1, 0, 0, [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  [0, 1, 0, [-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  [0, -1, 0, [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  [0, 0, 1, [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [0, 0, -1, [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
]

export class Builder {
  constructor() {
    this.p = []
    this.n = []
    this.u = []
    this.c = []
    this.i = []
  }
  vert(x, y, z, nx, ny, nz, u, v, k = 1) {
    this.p.push(x, y, z)
    this.n.push(nx, ny, nz)
    this.u.push(u, v)
    this.c.push(c.r * k, c.g * k, c.b * k)
  }
  quad(a, b, d, e, nx, ny, nz, color, uv = [0, 0, 1, 1]) {
    c.set(color)
    const s = this.p.length / 3
    this.vert(...a, nx, ny, nz, uv[0], uv[1])
    this.vert(...b, nx, ny, nz, uv[2], uv[1])
    this.vert(...d, nx, ny, nz, uv[2], uv[3])
    this.vert(...e, nx, ny, nz, uv[0], uv[3])
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3)
  }
  // Box centred at x,y,z; yaw about Y, then roll about its own Z. taper narrows the top.
  box(x, y, z, w, h, d, yaw, color, { roll = 0, taper = 1, grow = 0, noBottom = false, plain = false } = {}) {
    c.set(color)
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll)
    const hx = w / 2 + grow, hy = h / 2 + grow, hz = d / 2 + grow
    const long = Math.max(w, h, d)
    for (const f of FACES) {
      if (noBottom && f[1] === -1) continue
      const s = this.p.length / 3
      const rot = (px, py, pz) => {
        const rx = px * cr - py * sr
        const ry = px * sr + py * cr
        return [rx * cy + pz * sy, ry, -rx * sy + pz * cy]
      }
      const nn = rot(f[0], f[1], f[2])
      for (let k = 0; k < 4; k++) {
        const v = f[3 + k]
        const t = v[1] > 0 ? taper : 1
        const q = rot(v[0] * hx * t, v[1] * hy, v[2] * hz * t)
        // Wood grain runs along the longest side (texture u).
        const along = w === long ? v[0] * hx : d === long ? v[2] * hz : v[1] * hy
        const across = h === long ? (f[0] ? v[2] * hz : v[0] * hx) : f[1] ? (w === long ? v[2] * hz : v[0] * hx) : v[1] * hy
        this.vert(x + q[0], y + q[1], z + q[2], nn[0], nn[1], nn[2], plain ? PLAIN_UV[0] : along * 0.5 + x * 0.37, plain ? PLAIN_UV[1] : across * 0.9 + z * 0.21)
      }
      this.i.push(s, s + 1, s + 2, s, s + 2, s + 3)
    }
    return this
  }
  // Four-sided pyramid cap; `d`: its depth when it is not square.
  cap(x, y, z, w, h, yaw, color, grow = 0, d = w) {
    return this.box(x, y + h / 2, z, w, h, d, yaw, color, { taper: 0.12, grow, noBottom: true })
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3))
    g.setIndex(this.i)
    return g
  }
}
