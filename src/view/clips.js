// Bloxity emotes and walk styles: keyframed bone rotations (degrees over the bind pose) played on
// a Bloxity avatar, on top of the game's own animator.
import { Euler, Quaternion } from 'three'
import { getWalkClip } from '../bloxity.js'

const API = 'https://api.bloxity.io/v1/avatar/emotes'
const RAD = Math.PI / 180
let emotes = null

function catalogue() {
  emotes ||= fetch(API)
    .then((r) => (r.ok ? r.json() : []))
    .then((d) => new Map((Array.isArray(d) ? d : d.emotes ?? d.items ?? []).map((e) => [String(e.id), e.clip])))
    .catch(() => {
      emotes = null // try again next time
      return new Map()
    })
  return emotes
}
export const emoteClip = async (id) => (await catalogue()).get(String(id)) ?? null
export const walkClip = (id) => getWalkClip(id)

const q = new Quaternion()
const e = new Euler()

// Writes the clip at `time` onto the avatar's bones, blended by `w`.
export function applyClip(avatar, clip, time, w) {
  const len = clip.len || 1
  const t = clip.loop ? time % len : Math.min(time, len)
  for (const name in clip.tracks) {
    const bind = avatar.byName.get(name)
    const keys = clip.tracks[name]
    if (!bind || !keys?.length) continue
    let i = 0
    while (i < keys.length - 1 && keys[i + 1][0] <= t) i++
    const a = keys[i]
    const b = keys[i + 1] ?? (clip.loop ? keys[0] : a)
    const span = (keys[i + 1] ? b[0] : len) - a[0]
    let k = span > 0 ? Math.min(1, Math.max(0, (t - a[0]) / span)) : 0
    k = k * k * (3 - 2 * k)
    e.set((a[1] + (b[1] - a[1]) * k) * RAD, (a[2] + (b[2] - a[2]) * k) * RAD, (a[3] + (b[3] - a[3]) * k) * RAD, 'XYZ')
    q.copy(bind.rest).multiply(q2.setFromEuler(e))
    bind.bone.quaternion.slerp(q, w)
  }
}
const q2 = new Quaternion()
