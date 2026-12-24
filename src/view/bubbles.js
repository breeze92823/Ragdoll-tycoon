// Chat speech bubbles over players' heads (the chat itself is Bloxity's).
import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three'
import { FONT } from '../config.js'

const W = 384
const H = 112

export class Bubbles {
  constructor(scene) {
    this.scene = scene
    this.list = [] // [team] = { sprite, canvas, t }
  }

  make() {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const sprite = new Sprite(new SpriteMaterial({ map: texture, depthTest: false }))
    sprite.scale.set((2.4 * W) / 384, (2.4 * H) / 384, 1)
    sprite.renderOrder = 40
    sprite.visible = false
    this.scene.add(sprite)
    return { sprite, canvas, t: 0 }
  }

  say(team, text) {
    const b = (this.list[team] ||= this.make())
    const g = b.canvas.getContext('2d')
    g.clearRect(0, 0, W, H)
    g.font = `600 30px ${FONT}, sans-serif`
    const lines = ['']
    for (const word of String(text).slice(0, 80).split(/\s+/)) {
      const i = lines.length - 1
      const next = lines[i] ? `${lines[i]} ${word}` : word
      if (!lines[i] || g.measureText(next).width < W - 32) lines[i] = next
      else if (lines.length < 2) lines.push(word)
      else break
    }
    g.fillStyle = 'rgba(16,18,26,.85)'
    g.beginPath()
    g.roundRect(0, 0, W, lines.length * 40 + 24, 18)
    g.fill()
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    lines.forEach((l, i) => g.fillText(l, W / 2, 34 + i * 40, W - 24))
    b.sprite.material.map.needsUpdate = true
    b.t = 4
  }

  // head(team) -> the drawn position of that team's hero, or null.
  update(dt, head) {
    for (let team = 0; team < this.list.length; team++) {
      const b = this.list[team]
      if (!b) continue
      b.t -= dt
      const p = b.t > 0 ? head(team) : null
      b.sprite.visible = !!p
      if (p) b.sprite.position.set(p.x, p.y + 3.1, p.z)
    }
  }
}
