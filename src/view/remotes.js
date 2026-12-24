// The other players of a room as Bloxity avatars. Only near ones are drawn that way: beyond the
// range (much shorter on phones) they are the same instanced bodies as the bots, which cost one
// draw call for all of them.
import { Frustum, Matrix4, Sphere, Vector3 } from 'three'
import { COARSE_POINTER, TEAMS } from '../config.js'
import { Avatars } from './avatars.js'
import { parseLook, walkKey } from './look.js'

const HERO_RANGE = COARSE_POINTER ? 26 : 45
const CLONE_RANGE = COARSE_POINTER ? 13 : 28
const CLONE_POOL = COARSE_POINTER ? 2 : 4 // per player: their clones and bodies near the camera
const frustum = new Frustum()
const matrix = new Matrix4()
const sphere = new Sphere(new Vector3(), 2.2)

export class Remotes {
  constructor(scene) {
    this.scene = scene
    this.teams = [] // [local team] = { avatars, key }
    this.onInstall = null
  }

  // roster: [local team] = { human, avatar, walk } (team 0 is this player).
  setRoster(roster) {
    for (let team = 1; team < TEAMS.length; team++) {
      const r = roster[team]
      const key = r?.human && r.avatar ? r.avatar : ''
      let t = this.teams[team]
      if (t && t.key !== key) {
        t.avatars.dispose()
        t = this.teams[team] = undefined
      }
      if (!key) continue
      const walk = walkKey(r.walk)
      if (t) {
        void t.avatars.setWalk(walk)
        continue
      }
      const look = parseLook(key)
      if (!look) continue
      const avatars = new Avatars(this.scene, { look: { look, walk }, color: TEAMS[team].color, pool: CLONE_POOL, band: true })
      avatars.onInstall = () => this.onInstall?.()
      this.teams[team] = { avatars, key }
    }
  }

  emote(team, id) {
    void this.teams[team]?.avatars.emote(id)
  }

  begin(camera) {
    this.camera = camera
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const t of this.teams) t?.avatars.begin()
  }
  // Can this be skipped outright (behind the camera)?
  culled(x, y, z) {
    sphere.center.set(x, y + 1, z)
    return !frustum.intersectsSphere(sphere)
  }
  // The avatar to draw this fighter or body with, or null for an instanced body.
  get(team, hero, key, x, z) {
    const a = this.teams[team]?.avatars
    if (!a?.player) return null
    const range = hero ? HERO_RANGE : CLONE_RANGE
    const dx = x - this.camera.position.x
    const dz = z - this.camera.position.z
    if (dx * dx + dz * dz > range * range) return null
    return hero ? a.player : a.take(key)
  }
  groups() {
    return this.teams.flatMap((t) => (t?.avatars.player ? [t.avatars.player, ...t.avatars.pool].map((a) => a.group) : []))
  }
  end() {
    for (const t of this.teams) t?.avatars.end()
  }
}
