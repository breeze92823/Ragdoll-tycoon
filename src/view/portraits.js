// The clone cards' pictures: the player's own avatar dressed as each clone type. Each is drawn once,
// into a corner of the game's canvas just before a frame covers it, and kept as an image until the
// avatar changes.
import { CanvasTexture, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SRGBColorSpace, Vector4 } from 'three'
import { CLONE_TYPES } from '../config.js'
import { statsOf, TYPE_KEYS } from '../sim/base.js'
import { Animator } from './animator.js'
import { CH, CharacterRenderer, forwardKinematics, frames, headSize, PARTS, STRIDE } from './characters.js'
import { swordOf, swordScale } from './gear.js'

const W = 220
const H = 250
const POSE = { grounded: true, vx: 0, vz: 0, vy: 0, intent: {}, act: 0, state: 0, player: true, human: false, hitstop: 0 }

export class Portraits {
  constructor(avatars) {
    this.avatars = avatars
    this.images = {} // type -> data URL
    this.queue = [...TYPE_KEYS]
    this.onImage = null
    this.version = 0
    this.avatar = null
    const s = (this.scene = new Scene())
    const sun = new DirectionalLight('#fff4e0', 2.4)
    sun.position.set(-2, 4, 5)
    s.add(new HemisphereLight('#e6f1ff', '#8a7f78', 2), sun)
    this.chars = new CharacterRenderer(s, 2)
    this.camera = new PerspectiveCamera(26, W / H, 0.1, 30)
    this.paper = document.createElement('canvas')
    this.paper.width = 4
    this.paper.height = 64
    s.background = new CanvasTexture(this.paper)
    s.background.colorSpace = SRGBColorSpace
    this.out = document.createElement('canvas')
    this.out.width = W
    this.out.height = H
    this.parts = new Float32Array(PARTS * STRIDE)
  }

  // A new look: every picture is out of date. The old ones stay up until they are replaced.
  refresh() {
    this.avatar?.group.removeFromParent()
    this.avatar = null
    this.queue = [...TYPE_KEYS]
  }

  // One picture per frame, while there are any to draw.
  update(renderer) {
    if (!this.queue.length || !this.avatars.template) return
    this.draw(renderer, this.queue.shift())
  }

  draw(renderer, type) {
    if (!this.avatar) this.scene.add((this.avatar = this.avatars.copy()).group)
    const kit = statsOf('clone', type)
    const f = { ...POSE, type, stats: kit }
    const anim = new Animator()
    anim.reset()
    anim.phase = 0
    anim.time = 1
    for (let i = 0; i < 40; i++) anim.update(f, 1 / 30)
    const p = anim.pose
    if (type === 'dwarf') p[CH.WX] = 0.25 // hammer down, or it hides his face
    forwardKinematics(p, 0, 0, 0, 0.32, this.parts, 0, kit.w, kit.h)
    const av = this.avatar
    for (let i = 0; i < 12; i++) av.pose(0.1, f, { x: 0, y: 0, z: 0, yaw: 0.32 }, this.parts, 0, 1, type === 'clone' ? 0 : 1)
    av.setShape(1, kit.w, kit.h)
    av.tint(0)
    av.gearFrames(frames)
    this.chars.setFx(0, 1, 0, 0)
    if (swordOf(type) >= 0) this.chars.addWeapon(frames.right, 0, 0.92 * headSize(kit.w, kit.h) * swordScale(type), p[CH.WX], p[CH.WZ])
    this.chars.addGear(frames, kit, 1, true, p[CH.WX], p[CH.WZ])
    this.chars.flush()

    // Framed so that small types look small.
    const tall = type === 'tall'
    this.camera.position.set(0, tall ? 1.75 : 1.3, tall ? 7.4 : 5.7)
    this.camera.lookAt(0, tall ? 1.36 : 1.06, 0)
    const g = this.paper.getContext('2d')
    const sky = g.createLinearGradient(0, 0, 0, 64)
    sky.addColorStop(0, shade(CLONE_TYPES[type].color, 0.62))
    sky.addColorStop(1, shade(CLONE_TYPES[type].color, 1))
    g.fillStyle = sky
    g.fillRect(0, 0, 4, 64)
    this.scene.background.needsUpdate = true

    const old = renderer.getViewport(new Vector4())
    const ratio = renderer.getPixelRatio()
    const shadows = renderer.shadowMap.needsUpdate
    renderer.setViewport(0, 0, W / ratio, H / ratio)
    renderer.setScissor(0, 0, W / ratio, H / ratio)
    renderer.setScissorTest(true)
    renderer.render(this.scene, this.camera)
    renderer.setScissorTest(false)
    renderer.setViewport(old)
    renderer.shadowMap.needsUpdate = shadows
    const c = renderer.domElement
    this.out.getContext('2d').drawImage(c, 0, c.height - H, W, H, 0, 0, W, H)
    this.images[type] = this.out.toDataURL('image/webp', 0.9)
    this.version++
    this.onImage?.(type)
  }
}
function shade(hex, k) {
  const v = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k))
  return `rgb(${v})`
}
