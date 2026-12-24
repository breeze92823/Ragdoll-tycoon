// The player's original avatar, plus copies of it for the player's clones and their bodies.
// Standing, running and jumping use the original animator untouched. Fighting, crawling and
// ragdoll poses are blended over it from the shared part transforms (see characters.js).
import { BoxGeometry, Group, Matrix4, Mesh, MeshDepthMaterial, MeshStandardMaterial, Object3D, Quaternion, RGBADepthPacking, SkinnedMesh, Vector3 } from 'three'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as bloxity from '../bloxity.js'
import { PHYSICS, PLAYER_DIMS, RIG_HEIGHT, TEAMS } from '../config.js'
import { makeAnimator } from '../avatar/animator.js'
import { buildDefaultCharacter } from '../avatar/character.js'
import { applyClip, emoteClip, walkClip } from './clips.js'
import { buildLook, HELD_RIGHT } from './look.js'
import { DIM, fkRoot, headSize, PART, STRIDE } from './characters.js'
import { AVATAR_TINT } from './gear.js'

const UNIT = PLAYER_DIMS.height / RIG_HEIGHT
const HIP = 2.4 * UNIT
const TORSO_MID = 3.6 * UNIT
const POOL = 14 // clones, the ones being built, the cauldron's helper and fallen ones

const a = new Quaternion()
const b = new Quaternion()
const c = new Quaternion()
const inv = new Quaternion()
const v = new Vector3()
const m = new Matrix4()
const quat = (t, part, o, out) => out.set(t[o + part * STRIDE + 3], t[o + part * STRIDE + 4], t[o + part * STRIDE + 5], t[o + part * STRIDE + 6])

// bone -> [part, parent part (-1 = body root)]
const LINKS = {
  Spine1: [PART.TORSO, -1], Neck1: [PART.HEAD, PART.TORSO],
  ArmL1: [PART.UA_L, PART.TORSO], ArmL2: [PART.FA_L, PART.UA_L], ArmR1: [PART.UA_R, PART.TORSO], ArmR2: [PART.FA_R, PART.UA_R],
  LegL1: [PART.TH_L, -1], LegL2: [PART.SH_L, PART.TH_L], LegR1: [PART.TH_R, -1], LegR2: [PART.SH_R, PART.TH_R],
}

const skinnedDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })

export class Avatar {
  constructor(root) {
    this.group = new Group()
    this.root = root
    this.group.add(root)
    this.group.visible = false
    // Hidden copies cost nothing: skip their bones in the scene's matrix pass.
    this.group.updateMatrixWorld = function (force) {
      if (this.visible) Object3D.prototype.updateMatrixWorld.call(this, force)
    }
    root.traverse((o) => o.isSkinnedMesh && (o.customDepthMaterial = skinnedDepth))
    this.animator = makeAnimator(root)
    this.weight = 0
    this.legs = 0
    const byBone = new Map(this.animator.rig.bindings.map((q) => [q.bone, q]))
    this.links = []
    for (const [name, [part, parent]] of Object.entries(LINKS)) {
      const bone = root.nodes?.[name]
      const bind = byBone.get(bone)
      if (bind) this.links.push({ bone, bind, part, parent, leg: name.startsWith('Leg') })
    }
    this.byName = new Map([...byBone].map(([bone, bind]) => [bone.name, { bone, rest: bind.rest }]))
    this.emote = null // { clip, t }
    this.walk = null // the worn walk style's clip
    this.stride = 0
    this.walking = 0
    this.held = root.getObjectByName(HELD_RIGHT) // the player's right-hand item, if any
    this.calm = 9 // s since it last swung or was hit
    this.still = ['Rig1', 'Spine2'].map((n) => byBone.get(root.nodes?.[n])).filter(Boolean)
    // A grip in the right hand: in the bind pose its axes match the character's.
    this.grip = new Object3D()
    const hand = root.nodes?.ArmR2 ?? root.nodes?.ArmR1
    Object3D.prototype.updateMatrixWorld.call(this.group, true)
    this.grip.quaternion.copy(hand.getWorldQuaternion(a).invert())
    const shoulder = root.nodes.ArmR1.getWorldPosition(new Vector3())
    // The hand is the end of the arm, just under 2.4 rig units below the shoulder.
    this.grip.position.copy(hand.worldToLocal(v.set(shoulder.x, shoulder.y - 2.15 * UNIT, shoulder.z)))
    hand.add(this.grip)
    // The same for what clone types wear.
    const spot = (bone, y, x = 0) => {
      const o = new Object3D()
      if (!bone) return this.grip
      o.quaternion.copy(bone.getWorldQuaternion(a).invert())
      o.position.copy(bone.worldToLocal(v.set(x, y, 0)))
      bone.add(o)
      return o
    }
    const neck = root.nodes.Neck1
    const left = root.nodes.ArmL1.getWorldPosition(new Vector3())
    this.spots = {
      right: this.grip,
      left: spot(root.nodes.ArmL2 ?? root.nodes.ArmL1, left.y - 2.15 * UNIT, left.x),
      torso: spot(root.nodes.Spine1, TORSO_MID),
      head: spot(neck, (neck?.getWorldPosition(v).y ?? 0) + 0.86 * UNIT),
    }
    this.neck = neck
    this.neckScale = neck?.scale.clone()
    this.w = this.h = 1
    this.materials = new Set()
    root.traverse((o) => o.material && this.materials.add(o.material))
    for (const q of this.materials) q.userData.base = q.color?.clone()
    this.flash = -1
    this.mut = ''
  }

  // The build of a clone type; the head keeps its proportions.
  setShape(s, w = 1, h = 1) {
    this.group.scale.set(s * w, s * h, s * w)
    if (w === this.w && h === this.h) return
    this.w = w
    this.h = h
    const k = headSize(w, h)
    this.neck?.scale.set((this.neckScale.x * k) / w, (this.neckScale.y * k) / h, (this.neckScale.z * k) / w)
  }

  // Original locomotion for this frame.
  locomote(dt, f) {
    this.animator.update(dt, { grounded: f.grounded, speed: Math.hypot(f.vx, f.vz), verticalVelocity: f.vy, turn: 0 })
  }

  // Turns the bones toward the part transforms by `w` (legs by `lw`).
  overlay(t, o, rootQ, w, lw) {
    inv.copy(rootQ).invert()
    for (const k of this.still) k.bone.quaternion.slerp(k.rest, w)
    for (const l of this.links) {
      const s = l.leg ? lw : w
      if (s <= 0) continue
      if (l.parent < 0) a.copy(inv)
      else quat(t, l.parent, o, a).invert()
      a.multiply(quat(t, l.part, o, b)) // rotation in character axes, relative to the parent
      // Express it along the axes this bone was bound with.
      const { axisX: X, axisY: Y, axisZ: Z, rest } = l.bind
      c.set(a.x * X.x + a.y * Y.x + a.z * Z.x, a.x * X.y + a.y * Y.y + a.z * Z.y, a.x * X.z + a.y * Y.z + a.z * Z.z, a.w).multiply(rest)
      if (s >= 1) l.bone.quaternion.copy(c)
      else l.bone.quaternion.slerp(c, s)
    }
  }

  // A living character. fight: 0 = pure original animation, 1 = pose from the parts.
  pose(dt, f, show, t, o, fight, legs) {
    this.group.visible = true
    this.locomote(dt, f)
    this.weight += (fight - this.weight) * (1 - Math.exp(-dt * (fight > this.weight ? 38 : 13)))
    this.legs += (legs - this.legs) * (1 - Math.exp(-dt * 20))
    const g = this.group
    g.position.set(show.x, show.y, show.z)
    g.quaternion.setFromAxisAngle(UP, show.yaw)
    if (this.weight > 0.01) {
      const w = this.weight
      b.set(fkRoot.q[0], fkRoot.q[1], fkRoot.q[2], fkRoot.q[3])
      rq.copy(b)
      // Hips keep their height above the ground in proportion to this body's leg length.
      v.set(0, -HIP * f.stats.h, 0).applyQuaternion(rq)
      v.x += fkRoot.p[0]
      v.z += fkRoot.p[2]
      v.y += show.y + (fkRoot.p[1] - show.y) * (HIP / DIM.hipY)
      const lw = Math.min(this.legs, w)
      g.position.lerp(v, Math.max(lw, w * 0.35))
      g.quaternion.slerp(rq, w)
      this.root.position.y *= 1 - w
      this.overlay(t, o, rq, w, lw)
    }
    this.clips(dt, f)
  }

  // Bloxity walk style while moving, emote while standing; fighting overrides both.
  clips(dt, f) {
    const speed = Math.hypot(f.vx, f.vz)
    const free = this.weight < 0.05 && f.grounded
    if (this.walk) {
      this.walking += ((free && speed > 1 ? 1 : 0) - this.walking) * (1 - Math.exp(-dt * 12))
      this.stride += (dt * speed) / PHYSICS.walkSpeed
      if (this.walking > 0.01) applyClip(this, this.walk, this.stride, this.walking)
    }
    const m = this.emote
    if (!m) return
    if (!free || speed > 0.6 || (!m.clip.loop && m.t > (m.clip.len || 1))) {
      this.emote = null
      return
    }
    applyClip(this, m.clip, (m.t += dt), Math.min(1, m.t / 0.1))
  }

  // A dead body: every bone follows its ragdoll part.
  limp(t, o, h = 1) {
    this.group.visible = true
    quat(t, PART.TORSO, o, rq)
    this.root.position.y = 0
    this.root.rotation.set(0, 0, 0)
    v.set(0, -TORSO_MID * h, 0).applyQuaternion(rq)
    this.group.position.set(t[o] + v.x, t[o + 1] + v.y, t[o + 2] + v.z)
    this.group.quaternion.copy(rq)
    this.overlay(t, o, rq, 1, 1)
  }

  tint(flash, green = 0, gold = 0, mut = '') {
    const key = flash + green * 7 + gold * 31
    const { mul, glow } = AVATAR_TINT[mut]
    if (mut !== this.mut) {
      this.mut = mut
      this.flash = -1
      for (const q of this.materials) if (q.color) q.color.copy(q.userData.base), (q.color.r *= mul[0]), (q.color.g *= mul[1]), (q.color.b *= mul[2])
    }
    if (key !== this.flash) {
      this.flash = key
      for (const q of this.materials) q.emissive?.setRGB(Math.min(1, glow[0] + flash + gold * 0.35), Math.min(1, glow[1] + flash + green * 0.55 + gold * 0.28), Math.min(1, glow[2] + flash + green * 0.28 + gold * 0.08))
    }
  }

  // The right hand carries the player's own item until there is fighting, then the sword.
  // Returns whether the sword should be drawn.
  swordOut(dt, fighting) {
    if (!this.held) return true
    this.calm = fighting ? 0 : this.calm + dt
    this.held.visible = this.calm > 3
    return !this.held.visible
  }

  // World transform of the hand, written as position + quaternion.
  hand(out) {
    this.group.updateMatrixWorld(true)
    this.frame(this.grip, out)
  }
  // Everything gear attaches to (see `frames` in characters.js).
  gearFrames(out) {
    this.group.updateMatrixWorld(true)
    for (const k in this.spots) this.frame(this.spots[k], out[k])
  }
  frame(o, out) {
    m.copy(o.matrixWorld).decompose(v, a, s)
    out[0] = v.x
    out[1] = v.y
    out[2] = v.z
    out[3] = a.x
    out[4] = a.y
    out[5] = a.z
    out[6] = a.w
  }
}
const s = new Vector3()
const rq = new Quaternion()
const UP = new Vector3(0, 1, 0)

// Own copies of the materials, so flashing one character never flashes another.
function ownMaterials(root) {
  const seen = new Map()
  root.traverse((o) => {
    if (!o.material) return
    if (!seen.has(o.material)) seen.set(o.material, o.material.clone())
    o.material = seen.get(o.material)
  })
}
function indexNodes(root) {
  root.nodes = {}
  root.traverse((o) => o.name && (root.nodes[o.name] = o))
  return root
}
// The avatar's body meshes share one skin and one skeleton, so copies draw them as one mesh.
function mergeBody(root) {
  const parts = []
  root.traverse((o) => o.isSkinnedMesh && parts.push(o))
  if (parts.length < 2 || parts.some((p) => p.material !== parts[0].material || p.skeleton.bones.length !== parts[0].skeleton.bones.length)) return
  const names = Object.keys(parts[0].geometry.attributes).filter((n) => parts.every((p) => p.geometry.attributes[n]))
  const geos = parts.map((p) => {
    const g = p.geometry.clone()
    for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n)
    g.morphAttributes = {}
    return p.geometry.index ? g.toNonIndexed() : g
  })
  const merged = mergeGeometries(geos)
  if (!merged) return // incompatible cosmetic: keep separate meshes
  const first = parts[0]
  const mesh = new SkinnedMesh(merged, first.material)
  mesh.name = 'body'
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.position.copy(first.position)
  mesh.quaternion.copy(first.quaternion)
  mesh.scale.copy(first.scale)
  mesh.bindMode = first.bindMode
  first.parent.add(mesh)
  mesh.bind(first.skeleton, first.bindMatrix)
  for (const p of parts) p.removeFromParent()
}

// One player's avatar and the copies of it their clones wear. Without `look` it follows this
// player's own Bloxity avatar.
export class Avatars {
  constructor(scene, { look = null, color = TEAMS[0].color, pool = POOL, band = false } = {}) {
    this.scene = scene
    this.color = color
    this.size = pool
    this.heroBand = band
    this.walkStyle = ''
    this.walkData = null
    this.pool = []
    this.used = 0
    this.generation = 0
    this.ready = false
    if (look) {
      this.look = look.look
      this.pool = []
      this.owner = new Map()
      this.player = null
      this.setWalk(look.walk)
      void this.load()
      return
    }
    this.look = null
    this.install(buildDefaultCharacter()) // visible at once; replaced when the rig loads
    let signedIn = null
    this.off = [
      bloxity.subscribeAuth((st) => {
        if (!!st.user === signedIn) return
        signedIn = !!st.user
        void this.load()
      }),
      bloxity.onAvatarChanged(() => this.load()),
      bloxity.onProportionsChanged(() => this.load()),
    ]
  }

  async setWalk(id) {
    if (id === this.walkStyle) return
    this.walkStyle = id
    this.walkData = id ? await walkClip(id) : null
    for (const p of [this.player, ...this.pool]) if (p) p.walk = this.walkData
  }

  async emote(id) {
    const clip = id ? await emoteClip(id) : null
    if (this.player) this.player.emote = clip && { clip, t: 0 }
  }

  dispose() {
    this.dead = true
    this.generation++
    for (const p of [this.player, ...this.pool]) {
      if (!p) continue
      p.group.removeFromParent()
      for (const q of p.materials) q.dispose()
    }
    for (const d of this.owned ?? []) d.dispose()
    this.player = null
    this.pool = []
  }

  async load() {
    const mine = ++this.generation // only the newest request may land
    try {
      const own = () => {
        const user = bloxity.authState.user
        this.setWalk(bloxity.getWalkId())
        return user ? { equipped: bloxity.getEquippedAvatar(), proportions: bloxity.getProportions(), skin: bloxity.getSkinTextureUrl() } : null
      }
      const root = await buildLook(this.look ?? own())
      if (mine !== this.generation) return
      this.install(root)
    } finally {
      if (mine === this.generation) this.ready = true
    }
  }

  install(root) {
    for (const p of [this.player, ...this.pool]) p?.group.removeFromParent()
    for (const d of this.owned ?? []) d.dispose()
    const template = indexNodes(cloneSkeleton(root))
    mergeBody(template)
    // Clones wear a headband in the team colour.
    const band = new Mesh(new BoxGeometry(1.76, 0.3, 1.76), new MeshStandardMaterial({ color: this.color, roughness: 0.7 }))
    band.position.y = 1.18
    band.name = 'team_band'
    template.nodes.Neck1?.add(band)
    indexNodes(template)
    // Freed when this look is replaced or its player leaves (the shared rig's geometry is not).
    this.owned = []
    template.traverse((o) => o.name === 'body' && this.owned.push(o.geometry))
    if (this.heroBand) indexNodes(root).nodes.Neck1?.add(band.clone())
    this.template = template
    this.pool = Array.from({ length: this.size }, () => this.copy())
    ownMaterials(root)
    this.player = new Avatar(root)
    for (const p of [this.player, ...this.pool]) {
      p.walk = this.walkData
      this.scene.add(p.group)
    }
    this.owner = new Map()
    this.onInstall?.()
  }

  // Another copy of the clones' look.
  copy() {
    const copy = indexNodes(cloneSkeleton(this.template))
    ownMaterials(copy)
    return new Avatar(copy)
  }

  // Each character key keeps the same copy from frame to frame, so its animation is continuous.
  begin() {
    this.stamp = (this.stamp ?? 0) + 1
    if (this.player) this.player.group.visible = false
  }
  take(key) {
    let av = this.owner.get(key)
    if (!av) {
      av = this.pool.find((p) => p.stamp === undefined || p.stamp < this.stamp - 1)
      if (!av) return null
      for (const [k, o] of this.owner) if (o === av) this.owner.delete(k)
      this.owner.set(key, av)
      av.weight = av.legs = 0
    }
    av.stamp = this.stamp
    return av
  }
  end() {
    for (const p of this.pool) if (p.stamp !== this.stamp) p.group.visible = false
  }
}
