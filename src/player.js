// The player state the original camera reads. Movement itself runs in the simulation with
// the original PHYSICS values; this module mirrors the result every frame.
import { PLAYER_DIMS } from './config.js'

export const player = {
  position: { x: 0, y: 0, z: 0 },
  renderPosition: { x: 0, y: 0, z: 0 }, // feet, interpolated for this frame
  velocity: { x: 0, y: 0, z: 0 },
  grounded: true,
  facing: 0,
  dims: { ...PLAYER_DIMS },
}

export function mirrorPlayer(f, alpha) {
  const p = player.position
  p.x = f.x
  p.y = f.y
  p.z = f.z
  const r = player.renderPosition
  r.x = f.px + (f.x - f.px) * alpha
  r.y = f.py + (f.y - f.py) * alpha
  r.z = f.pz + (f.z - f.pz) * alpha
  player.velocity.x = f.vx
  player.velocity.y = f.vy
  player.velocity.z = f.vz
  player.grounded = f.grounded
  player.facing = f.yaw
}
