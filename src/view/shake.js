// Impact shake, added on top of the original camera after it has placed itself.
export class Shake {
  constructor(camera) {
    this.camera = camera
    this.a = this.t = this.kx = this.kz = 0
    this.reduced = false
  }
  shake(a, dx = 0, dz = 0) {
    const k = this.reduced ? 0.25 : 1
    this.a = Math.min(0.45, Math.max(this.a, a * k))
    this.kx = dx * a * k
    this.kz = dz * a * k
  }
  update(dt) {
    this.t += dt * 38
    this.a *= Math.exp(-dt * 8.5)
    this.kx *= Math.exp(-dt * 12)
    this.kz *= Math.exp(-dt * 12)
    const c = this.camera
    if (this.a > 0.002) {
      const s = this.a * 0.6
      c.position.x += Math.sin(this.t * 1.3) * s + this.kx
      c.position.y = Math.max(0.3, c.position.y + Math.sin(this.t * 1.7 + 1) * s)
      c.position.z += Math.cos(this.t * 1.1) * s + this.kz
      c.rotateZ(Math.sin(this.t) * this.a * 0.05)
    }
    c.updateMatrixWorld()
  }
}
