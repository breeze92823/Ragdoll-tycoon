// Glowing chevrons on the ground that lead the player to a point.
import { BoxGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SPRITE } from './effects.js'

const MAX = 12
const m = new Matrix4()
const q = new Quaternion()
const v = new Vector3()
const s = new Vector3()
const UP = new Vector3(0, 1, 0)

export class Arrows {
  constructor(scene) {
    const arm = (side) => {
      const g = new BoxGeometry(0.2, 0.07, 0.72)
      g.translate(0, 0, -0.3)
      g.rotateY(side * 0.86)
      return g
    }
    this.mesh = new InstancedMesh(mergeGeometries([arm(1), arm(-1)]), new MeshBasicMaterial({ color: '#2dffb0' }), MAX)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  update(time, on, x, z, tx, tz, quads) {
    let n = 0
    const dx = tx - x
    const dz = tz - z
    const d = Math.hypot(dx, dz)
    if (on && d > 2.4) {
      const yaw = Math.atan2(dx, dz)
      q.setFromAxisAngle(UP, yaw)
      const gap = Math.max(1.5, d / MAX)
      for (let t = 1.2 + ((time * 1.8) % gap); t < d - 1.3 && n < MAX; t += gap) {
        const edge = Math.min(1, (t - 1.2) / 0.8, (d - 1.3 - t) / 0.8)
        const k = Math.max(0.01, edge) * (1 + 0.09 * Math.sin(time * 8 - t * 1.4))
        const px = x + (dx / d) * t
        const pz = z + (dz / d) * t
        this.mesh.setMatrixAt(n++, m.compose(v.set(px, 0.09, pz), q, s.set(k, 1, k)))
        quads.add(px, 0.05, pz, 1.9 * k, 1.9 * k, SPRITE.GLOW, 0.2, 1, 0.35, 0.75, 0, 1, 0.8)
      }
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (n) this.mesh.instanceMatrix.needsUpdate = true
  }
}
