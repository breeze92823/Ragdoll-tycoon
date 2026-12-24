// Allocation-free quaternion helpers on flat arrays (x, y, z, w).
export function setYXZ(out, o, x, y, z) {
  const c1 = Math.cos(x / 2), s1 = Math.sin(x / 2)
  const c2 = Math.cos(y / 2), s2 = Math.sin(y / 2)
  const c3 = Math.cos(z / 2), s3 = Math.sin(z / 2)
  out[o] = s1 * c2 * c3 + c1 * s2 * s3
  out[o + 1] = c1 * s2 * c3 - s1 * c2 * s3
  out[o + 2] = c1 * c2 * s3 - s1 * s2 * c3
  out[o + 3] = c1 * c2 * c3 + s1 * s2 * s3
}
export function mul(out, o, a, ai, b, bi) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3]
  const bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3]
  out[o] = ax * bw + aw * bx + ay * bz - az * by
  out[o + 1] = ay * bw + aw * by + az * bx - ax * bz
  out[o + 2] = az * bw + aw * bz + ax * by - ay * bx
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
// out = p + q * v
export function transform(out, o, p, pi, q, qi, vx, vy, vz) {
  const x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3]
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  const px = p[pi], py = p[pi + 1], pz = p[pi + 2]
  out[o] = px + vx + w * tx + y * tz - z * ty
  out[o + 1] = py + vy + w * ty + z * tx - x * tz
  out[o + 2] = pz + vz + w * tz + x * ty - y * tx
}
export function axisAngle(out, o, x, y, z, a) {
  const s = Math.sin(a / 2)
  out[o] = x * s
  out[o + 1] = y * s
  out[o + 2] = z * s
  out[o + 3] = Math.cos(a / 2)
}
export function nlerp(out, o, a, ai, b, bi, t) {
  const d = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3]
  const s = d < 0 ? -t : t
  const k = 1 - t
  const x = a[ai] * k + b[bi] * s, y = a[ai + 1] * k + b[bi + 1] * s
  const z = a[ai + 2] * k + b[bi + 2] * s, w = a[ai + 3] * k + b[bi + 3] * s
  const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1)
  out[o] = x * l
  out[o + 1] = y * l
  out[o + 2] = z * l
  out[o + 3] = w * l
}
// Column-major 4x4 from position + quaternion + scale.
export function compose(m, o, p, pi, q, qi, sx, sy, sz) {
  const x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3]
  const x2 = x + x, y2 = y + y, z2 = z + z
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2
  const wx = w * x2, wy = w * y2, wz = w * z2
  m[o] = (1 - yy - zz) * sx
  m[o + 1] = (xy + wz) * sx
  m[o + 2] = (xz - wy) * sx
  m[o + 3] = 0
  m[o + 4] = (xy - wz) * sy
  m[o + 5] = (1 - xx - zz) * sy
  m[o + 6] = (yz + wx) * sy
  m[o + 7] = 0
  m[o + 8] = (xz + wy) * sz
  m[o + 9] = (yz - wx) * sz
  m[o + 10] = (1 - xx - yy) * sz
  m[o + 11] = 0
  m[o + 12] = p[pi]
  m[o + 13] = p[pi + 1]
  m[o + 14] = p[pi + 2]
  m[o + 15] = 1
}
