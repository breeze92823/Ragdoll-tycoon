// Every character body in the game is drawn from a dozen instanced meshes. Bodies are ten
// rigid parts; the same part transforms feed the ragdolls, so switching over is seamless.
import { BoxGeometry, BufferAttribute, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshDepthMaterial, MeshLambertMaterial, PlaneGeometry, RGBADepthPacking, SRGBColorSpace } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TEAMS } from '../config.js'
import { compose, mul, setYXZ, transform } from '../core/quat.js'
import { GEAR, GEAR_GEOMETRY, swordScale, tinted } from './gear.js'
import { MUT_KEYS } from '../sim/base.js'
import { LOOKS } from './looks.js'

// Body measurements, shared with ragdolls.js.
export const DIM = {
  hipY: 0.84, hipX: 0.175, thigh: 0.42, shin: 0.42,
  torsoW: 0.72, torsoH: 0.64, torsoD: 0.4,
  shoulderX: 0.475, shoulderY: 0.24, upper: 0.34, fore: 0.36,
  head: 0.52, neck: 0.03,
}
export const PART = { TORSO: 0, HEAD: 1, UA_L: 2, FA_L: 3, UA_R: 4, FA_R: 5, TH_L: 6, SH_L: 7, TH_R: 8, SH_R: 9 }
export const PARTS = 10
export const STRIDE = 7 // px py pz qx qy qz qw per part

// Pose channels (radians / metres). +X rotation leans forward / swings a limb back.
export const CH = {
  Y: 0, PITCH: 1, YAW: 2, ROLL: 3, TX: 4, TY: 5, TZ: 6, HX: 7, HY: 8, HZ: 9,
  SLX: 10, SLY: 11, SLZ: 12, EL: 13, SRX: 14, SRY: 15, SRZ: 16, ER: 17,
  LLX: 18, LLZ: 19, KL: 20, LRX: 21, LRZ: 22, KR: 23, WX: 24, WZ: 25, FWD: 26, SCALE: 27,
}
export const CHANNELS = 28

const rp = new Float32Array(3)
const rq = new Float32Array(4)
export const fkRoot = { p: rp, q: rq } // hips of the last forwardKinematics() call
const tq = new Float32Array(4)
const jp = new Float32Array(3)
const jq = new Float32Array(4)
const kp = new Float32Array(3)
const lq = new Float32Array(4)

// Pose -> world transforms of the ten parts. w and h are the build: a Sumo is wide, a Dwarf short.
export const headSize = (w, h) => Math.sqrt(w * h)
export function forwardKinematics(p, x, y, z, yaw, out, o, w = 1, h = 1) {
  const s = p[CH.SCALE] * h
  const sw = p[CH.SCALE] * w
  const hip = (DIM.hipY + p[CH.Y]) * s
  setYXZ(rq, 0, p[CH.PITCH], yaw + p[CH.YAW], p[CH.ROLL])
  rp[0] = x + Math.sin(yaw) * p[CH.FWD] * s
  rp[1] = y + hip
  rp[2] = z + Math.cos(yaw) * p[CH.FWD] * s
  // Torso pivots at the hips.
  setYXZ(lq, 0, p[CH.TX], p[CH.TY], p[CH.TZ])
  mul(tq, 0, rq, 0, lq, 0)
  transform(out, o, rp, 0, tq, 0, 0, (DIM.torsoH / 2) * s, 0)
  put(out, o, tq)
  // Head
  transform(jp, 0, rp, 0, tq, 0, 0, (DIM.torsoH + DIM.neck) * s, 0)
  setYXZ(lq, 0, p[CH.HX], p[CH.HY], p[CH.HZ])
  mul(jq, 0, tq, 0, lq, 0)
  transform(out, o + STRIDE, jp, 0, jq, 0, 0, (DIM.head / 2) * p[CH.SCALE] * headSize(w, h), 0)
  put(out, o + STRIDE, jq)
  limb(out, o, PART.UA_L, tq, DIM.shoulderX * sw, (DIM.torsoH / 2 + DIM.shoulderY) * s, p[CH.SLX], p[CH.SLY], p[CH.SLZ], DIM.upper * s, p[CH.EL], DIM.fore * s)
  limb(out, o, PART.UA_R, tq, -DIM.shoulderX * sw, (DIM.torsoH / 2 + DIM.shoulderY) * s, p[CH.SRX], p[CH.SRY], p[CH.SRZ], DIM.upper * s, p[CH.ER], DIM.fore * s)
  limb(out, o, PART.TH_L, rq, DIM.hipX * sw, 0, p[CH.LLX], 0, p[CH.LLZ], DIM.thigh * s, p[CH.KL], DIM.shin * s)
  limb(out, o, PART.TH_R, rq, -DIM.hipX * sw, 0, p[CH.LRX], 0, p[CH.LRZ], DIM.thigh * s, p[CH.KR], DIM.shin * s)
}
function put(out, o, q) {
  out[o + 3] = q[0]
  out[o + 4] = q[1]
  out[o + 5] = q[2]
  out[o + 6] = q[3]
}
function limb(out, o, part, parentQ, jx, jy, rx, ry, rz, len1, bend, len2) {
  transform(jp, 0, rp, 0, parentQ, 0, jx, jy, 0)
  setYXZ(lq, 0, rx, ry, rz)
  mul(jq, 0, parentQ, 0, lq, 0)
  const a = o + part * STRIDE
  transform(out, a, jp, 0, jq, 0, 0, -len1 / 2, 0)
  put(out, a, jq)
  transform(kp, 0, jp, 0, jq, 0, 0, -len1, 0)
  setYXZ(lq, 0, bend, 0, 0)
  mul(tmpQ, 0, jq, 0, lq, 0)
  transform(out, a + STRIDE, kp, 0, tmpQ, 0, 0, -len2 / 2, 0)
  put(out, a + STRIDE, tmpQ)
}
const tmpQ = new Float32Array(4)

// --- Geometry --------------------------------------------------------------------------
// zone 0 = colour A, 1 = colour B, 2 = shaded A
function zoned(geo, zone, x = 0, y = 0, z = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.translate(x, y, z)
  g.deleteAttribute('uv')
  g.setAttribute('zone', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(zone), 1))
  return g
}
const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 1, r)
const box = (w, h, d) => new BoxGeometry(w, h, d)

function hairStyles() {
  const h = DIM.head
  const t = h / 2
  const cone = (r, l, x, y, z, rx, rz) => {
    const g = new ConeGeometry(r, l, 5)
    g.rotateX(rx)
    g.rotateZ(rz)
    return zoned(g, 0, x, y, z)
  }
  return [
    // Windswept: layered locks sweeping to one side
    mergeGeometries([
      zoned(rbox(h + 0.1, 0.2, h + 0.1, 0.08), 0, 0, t, -0.01),
      zoned(rbox(h + 0.12, 0.36, 0.16, 0.06), 0, 0, 0.08, -t + 0.01),
      zoned(rbox(0.12, 0.3, 0.34, 0.05), 0, t + 0.02, 0.1, -0.06),
      zoned(rbox(0.12, 0.3, 0.34, 0.05), 0, -t - 0.02, 0.1, -0.06),
      cone(0.13, 0.36, 0.15, t + 0.1, 0.2, 0.9, -0.7),
      cone(0.13, 0.38, -0.05, t + 0.13, 0.17, 0.7, -0.75),
      cone(0.13, 0.36, -0.2, t + 0.08, 0.15, 0.6, -0.9),
      cone(0.12, 0.34, 0.1, t + 0.1, -0.15, -0.8, -0.5),
    ]),
    // Buccaneer bandana with beard
    mergeGeometries([
      zoned(rbox(h + 0.08, 0.2, h + 0.08, 0.08), 1, 0, t - 0.03, 0),
      zoned(box(0.12, 0.09, 0.2), 1, 0.12, t - 0.1, -t - 0.08),
      zoned(rbox(h * 0.86, 0.22, 0.14, 0.05), 0, 0, -t + 0.03, t - 0.03),
      zoned(rbox(0.2, 0.14, 0.12, 0.04), 0, 0, -t - 0.1, t - 0.04),
    ]),
    // Long hair with a ribbon
    mergeGeometries([
      zoned(rbox(h + 0.12, 0.22, h + 0.12, 0.09), 0, 0, t - 0.02, -0.01),
      zoned(rbox(h + 0.12, 0.86, 0.2, 0.08), 0, 0, -0.16, -t - 0.02),
      zoned(rbox(0.13, 0.62, 0.32, 0.05), 0, t + 0.03, -0.1, -0.08),
      zoned(rbox(0.13, 0.62, 0.32, 0.05), 0, -t - 0.03, -0.1, -0.08),
      zoned(box(h + 0.15, 0.07, 0.1), 1, 0, t + 0.07, 0.08),
      zoned(box(0.17, 0.15, 0.08), 1, 0.17, t + 0.13, 0.08),
    ]),
    // Bucket helmet with plume
    mergeGeometries([
      zoned(rbox(h + 0.12, 0.3, h + 0.12, 0.07), 0, 0, t - 0.04, 0),
      zoned(box(0.09, 0.34, 0.06), 2, 0, 0.05, t + 0.06),
      zoned(rbox(0.12, 0.3, 0.46, 0.05), 1, 0, t + 0.24, -0.06),
      zoned(box(h + 0.15, 0.07, h + 0.15), 2, 0, t - 0.18, 0),
    ]),
    // Chef hat
    mergeGeometries([
      zoned(new CylinderGeometry(0.29, 0.28, 0.2, 10), 1, 0, t + 0.03, 0),
      zoned(new CylinderGeometry(0.37, 0.3, 0.26, 10), 0, 0, t + 0.24, 0),
      zoned(new CylinderGeometry(0.2, 0.35, 0.09, 10), 0, 0, t + 0.41, 0),
    ]),
    // Brawler headband
    mergeGeometries([
      zoned(rbox(h + 0.05, 0.11, h + 0.05, 0.04), 0, 0, 0.13, 0),
      zoned(box(0.06, 0.26, 0.05), 0, 0.07, 0.02, -t - 0.05),
      zoned(box(0.06, 0.2, 0.05), 0, -0.04, 0.04, -t - 0.06),
    ]),
  ]
}

// Weapons hang along -Y from the hand: zone 0 blade, 1 grip and guard.
function weaponMeshes() {
  const tip = (r, l, y, z = 0) => {
    const g = new ConeGeometry(r, l, 4)
    g.rotateY(Math.PI / 4)
    g.rotateX(Math.PI)
    g.scale(0.32, 1, 1)
    return zoned(g, 0, 0, y, z)
  }
  const katana = []
  for (let i = 0; i < 5; i++) katana.push(zoned(box(0.035, 0.29, 0.085), 0, 0, -0.26 - i * 0.27, 0.012 * i * i))
  return [
    mergeGeometries([zoned(box(0.05, 1.12, 0.12), 0, 0, -0.76), tip(0.085, 0.2, -1.41), zoned(rbox(0.09, 0.07, 0.4, 0.02), 1, 0, -0.18), zoned(box(0.07, 0.3, 0.07), 2, 0, -0.02), zoned(box(0.1, 0.1, 0.1), 1, 0, 0.16)]),
    mergeGeometries([...katana, tip(0.06, 0.2, -1.55, 0.19), zoned(new CylinderGeometry(0.12, 0.12, 0.04, 8), 1, 0, -0.11), zoned(box(0.06, 0.4, 0.075), 2, 0, 0.08)]),
    mergeGeometries([zoned(new CylinderGeometry(0.055, 0.13, 0.95, 7), 0, 0, -0.52), zoned(new CylinderGeometry(0.135, 0.135, 0.09, 7), 1, 0, -0.78), zoned(new CylinderGeometry(0.115, 0.12, 0.09, 7), 1, 0, -0.5), zoned(new CylinderGeometry(0.06, 0.06, 0.16, 7), 2, 0, 0.02)]),
  ]
}
const WEAPON_COLORS = [['#dfe7f2', '#d9a531'], ['#f3f6ff', '#e23b6d'], ['#c9ccd6', '#e8434a']]

// Faces: columns = calm, fierce, hurt, knocked out; rows = looks.
function faceTexture() {
  const S = 128
  const c = document.createElement('canvas')
  c.width = S * 4
  c.height = S * LOOKS.length
  const g = c.getContext('2d')
  g.lineCap = g.lineJoin = 'round'
  for (let row = 0; row < LOOKS.length; row++)
    for (let col = 0; col < 4; col++) {
      g.save()
      g.translate(col * S + 64, row * S + 64)
      const ink = '#1a1420'
      g.strokeStyle = g.fillStyle = ink
      const wide = row === 2 ? 25 : 27
      for (const s of [-1, 1]) {
        const x = s * wide
        if (col === 3) {
          g.lineWidth = 7
          g.beginPath()
          g.moveTo(x - 9, -19)
          g.lineTo(x + 9, -1)
          g.moveTo(x + 9, -19)
          g.lineTo(x - 9, -1)
          g.stroke()
          continue
        }
        if (col === 2) {
          g.lineWidth = 7
          g.beginPath()
          g.moveTo(x - 9 * s, -17)
          g.lineTo(x + 6 * s, -9)
          g.lineTo(x - 9 * s, -1)
          g.stroke()
        } else {
          g.beginPath()
          g.ellipse(x, -9, row === 2 ? 10 : 8.5, col === 1 ? 10 : 14, 0, 0, 7)
          g.fill()
          g.fillStyle = '#fff'
          g.beginPath()
          g.arc(x - 3, -14, 4, 0, 7)
          g.fill()
          g.fillStyle = ink
          if (row === 2) {
            g.lineWidth = 4
            g.beginPath()
            g.moveTo(x + 8 * s, -20)
            g.lineTo(x + 16 * s, -26)
            g.stroke()
          }
        }
        g.lineWidth = row === 1 ? 9 : 6
        if (row !== 5 || col === 1) {
          g.beginPath()
          const lift = col === 1 ? 7 : col === 2 ? -5 : 0
          g.moveTo(x - 12 * s, -32 + lift)
          g.lineTo(x + 11 * s, -34 - lift * 0.5)
          g.stroke()
        }
      }
      g.lineWidth = 6
      g.beginPath()
      if (col === 0) {
        if (row === 5) g.moveTo(-13, 26), g.lineTo(13, 26)
        else if (row === 3) g.moveTo(-14, 24), g.quadraticCurveTo(0, 28, 16, 18)
        else g.arc(0, 14, 17, 0.35, Math.PI - 0.35)
        g.stroke()
      } else if (col === 1) {
        g.roundRect(-18, 18, 36, 16, 5)
        g.fillStyle = '#fff'
        g.fill()
        g.lineWidth = 5
        g.stroke()
        g.beginPath()
        g.moveTo(0, 18)
        g.lineTo(0, 34)
        g.stroke()
      } else if (col === 2) {
        g.moveTo(-17, 28)
        g.quadraticCurveTo(-8, 18, 0, 27)
        g.quadraticCurveTo(8, 35, 17, 24)
        g.stroke()
      } else {
        g.ellipse(0, 27, 10, 8, 0, 0, 7)
        g.stroke()
      }
      if (row === 2 && col < 3) {
        g.fillStyle = 'rgba(255,110,130,.75)'
        for (const s of [-1, 1]) g.beginPath(), g.ellipse(s * 42, 12, 9, 6, 0, 0, 7), g.fill()
      }
      g.restore()
    }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Lambert material with two per-instance colours, a white hit flash, a glow tint and
// dithered fading (opaque, so no sorting).
// gear: vertices of other types' pieces collapse to a point.
const GEAR_PICK = 'if (abs(gid - iG) > 0.5) transformed = vec3(0.0);'
function partMaterial(params = {}, gear = false) {
  const m = new MeshLambertMaterial(params)
  const uv = !!params.map
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 iA; attribute vec3 iB; attribute vec4 iFx; ${uv ? '' : 'attribute float zone;'}
        ${gear ? 'attribute float gid; attribute float iG;' : ''}
        varying vec3 vTint; varying vec4 vFx;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${gear ? GEAR_PICK : ''}
        vFx = iFx; ${uv ? 'vTint = vec3(1.0);' : 'vTint = zone > 1.5 ? iA * 0.42 : (zone > 0.5 ? iB : iA);'}`)
    if (uv) s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', 'vMapUv = (uv + iA.xy) * vec2(0.25, ' + (1 / LOOKS.length).toFixed(6) + ');')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vTint; varying vec4 vFx;')
      .replace('#include <color_fragment>', `
        if (vFx.y < 0.995) { // ordered dither
          vec2 c = floor(mod(gl_FragCoord.xy, 4.0));
          float d = fract(dot(c, vec2(0.4375, 0.8125)) + 0.03125);
          if (d > vFx.y) discard;
        }
        diffuseColor.rgb *= vTint;`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += vec3(0.25, 1.0, 0.5) * vFx.z * 0.55 + vec3(1.0, 0.85, 0.3) * vFx.w * 0.4;
        outgoingLight = mix(outgoingLight, vec3(1.25), vFx.x);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => (uv ? 'part-face' : gear ? 'part-gear' : 'part')
  return m
}

const srgb = (hex) => {
  const c = new Color(hex)
  return [c.r, c.g, c.b]
}

const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
const gearDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
gearDepth.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gid; attribute float iG;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${GEAR_PICK}`)
}
gearDepth.customProgramCacheKey = () => 'gear-depth'

class Batch {
  constructor(scene, geometry, material, cap, shadow, gear = false) {
    this.mesh = new InstancedMesh(geometry, material, cap)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = shadow
    this.mesh.customDepthMaterial = gear ? gearDepth : depth
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.n = 0
    this.cap = cap
    const attr = (name, size) => {
      const a = new InstancedBufferAttribute(new Float32Array(cap * size), size)
      a.setUsage(DynamicDrawUsage)
      geometry.setAttribute(name, a)
      return a
    }
    this.a = attr('iA', 3)
    this.b = attr('iB', 3)
    this.fx = attr('iFx', 4)
    this.attrs = [this.mesh.instanceMatrix, this.a, this.b, this.fx]
    if (gear) this.attrs.push((this.gid = attr('iG', 1)))
    scene.add(this.mesh)
  }
  // t: transforms, o: offset of a part, optional local offset + scale
  add(t, o, sx, sy, sz, a, b, fx, id = 0) {
    const i = this.n
    if (i >= this.cap) return
    this.n++
    compose(this.mesh.instanceMatrix.array, i * 16, t, o, t, o + 3, sx, sy, sz)
    this.a.array.set(a, i * 3)
    this.b.array.set(b, i * 3)
    this.fx.array.set(fx, i * 4)
    if (this.gid) this.gid.array[i] = id
  }
  flush() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n) for (const a of this.attrs) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
    this.n = 0
  }
}

const PLAIN = { type: '', mut: '', w: 1, h: 1 }
// Where gear attaches on the body being drawn: position + quaternion each.
export const frames = { head: new Float32Array(7), torso: new Float32Array(7), left: new Float32Array(7), right: new Float32Array(7) }
// The hand at the end of a forearm.
function hold(t, a, s, out) {
  transform(out, 0, t, a, t, a + 3, 0, -(DIM.fore / 2 - 0.05) * s, 0)
  for (let i = 3; i < 7; i++) out[i] = t[a + i]
}
// A hand turned by the wrist.
function aim(hand, wx, wz) {
  setYXZ(lq, 0, wx, 0, wz)
  mul(hq, 3, hand, 3, lq, 0)
  hq[0] = hand[0]
  hq[1] = hand[1]
  hq[2] = hand[2]
  return hq
}
const hq = new Float32Array(7)
const fxv = new Float32Array(4)
const faceUv = new Float32Array(3)

export class CharacterRenderer {
  constructor(scene, cap = 92) {
    const mat = partMaterial()
    const D = DIM
    const torso = mergeGeometries([
      zoned(rbox(D.torsoW, D.torsoH, D.torsoD, 0.07), 0),
      zoned(box(D.torsoW + 0.02, 0.1, D.torsoD + 0.02), 1, 0, -D.torsoH / 2 + 0.09), // belt
      zoned(diagonal(box(0.15, D.torsoH * 1.14, D.torsoD + 0.03)), 1), // team sash
      zoned(box(0.26, 0.05, 0.3), 2, 0, D.torsoH / 2), // collar
    ])
    const upper = zoned(rbox(1, 1, 1, 0.2), 0)
    const fore = mergeGeometries([zoned(rbox(0.27, D.fore * 0.72, 0.29, 0.05), 0, 0, 0.05), zoned(box(0.235, 0.16, 0.255), 1, 0, -D.fore / 2 + 0.055)])
    const shin = mergeGeometries([zoned(rbox(0.31, D.shin * 0.78, 0.34, 0.05), 0, 0, 0.045), zoned(box(0.32, 0.14, 0.43), 1, 0, -D.shin / 2 + 0.07, 0.045)])
    const head = zoned(rbox(D.head, D.head, D.head, 0.12), 0)
    this.torso = new Batch(scene, torso, mat, cap, true)
    this.head = new Batch(scene, head, mat, cap, true)
    this.upper = new Batch(scene, upper, mat, cap * 4, true)
    this.fore = new Batch(scene, fore, mat, cap * 2, true)
    this.shin = new Batch(scene, shin, mat, cap * 2, true)
    this.hair = hairStyles().map((g) => new Batch(scene, g, mat, cap, false))
    this.weapons = weaponMeshes().map((g) => new Batch(scene, g, mat, cap, true))
    const face = new PlaneGeometry(0.46, 0.46)
    face.translate(0, -0.01, D.head / 2 + 0.006)
    this.face = new Batch(scene, face, partMaterial({ map: faceTexture(), alphaTest: 0.4, transparent: false }), cap, false)
    const gearMat = partMaterial({}, true)
    this.gear = Object.fromEntries(Object.entries(GEAR_GEOMETRY).map(([spot, make]) => [spot, new Batch(scene, make(), gearMat, cap * (spot === 'hand' ? 2 : 1), spot === 'hand', true)]))
    this.batches = [...Object.values(this.gear), this.torso, this.head, this.upper, this.fore, this.shin, ...this.hair, ...this.weapons, this.face]
    // [mutation][look]: the outfit in the colours of that mutation.
    const outfit = (l, mut) => ({ ...l, skinC: tinted(srgb(l.skin), mut), hairC: tinted(srgb(l.hairColor), mut), shirtC: tinted(srgb(l.shirt), mut), pantsC: tinted(srgb(l.pants), mut), shoesC: tinted(srgb(l.shoes), mut) })
    this.looks = Object.fromEntries(['', ...MUT_KEYS].map((mut) => [mut, LOOKS.map((l) => outfit(l, mut))]))
    this.teamColors = TEAMS.map((t) => srgb(t.color))
    this.neutral = srgb('#e8434a')
    this.weaponColors = Object.fromEntries(['', ...MUT_KEYS].map((mut) => [mut, WEAPON_COLORS.map((p) => p.map((c) => tinted(srgb(c), mut)))]))
  }

  // Adds one body for this frame. expr: 0 calm, 1 fierce, 2 hurt, 3 knocked out.
  // kit: { type, mut, w, h } of a clone; weapon: a sword mesh, -1 = none, armed = false: empty hands.
  add(t, o, look, team, weapon, scale, flash, fade, glow, guard, expr, wx = 0, wz = 0, kit = PLAIN, armed = weapon >= 0) {
    const l = this.looks[kit.mut][look]
    const tc = team >= 0 ? this.teamColors[team] : this.neutral
    fxv[0] = flash
    fxv[1] = fade
    fxv[2] = glow
    fxv[3] = guard
    const S = STRIDE
    const s = scale * kit.w
    const sy = scale * kit.h
    const hs = scale * headSize(kit.w, kit.h)
    this.torso.add(t, o, s, sy, s, l.shirtC, tc, fxv)
    this.head.add(t, o + S, hs, hs, hs, l.skinC, l.skinC, fxv)
    for (const p of [PART.UA_L, PART.UA_R]) {
      this.upper.add(t, o + p * S, 0.28 * s, (DIM.upper + 0.06) * sy, 0.3 * s, l.shirtC, l.shirtC, fxv)
      this.fore.add(t, o + (p + 1) * S, s, sy, s, l.shirtC, l.skinC, fxv)
    }
    for (const p of [PART.TH_L, PART.TH_R]) {
      this.upper.add(t, o + p * S, 0.325 * s, (DIM.thigh + 0.06) * sy, 0.35 * s, l.pantsC, l.pantsC, fxv)
      this.shin.add(t, o + (p + 1) * S, s, sy, s, l.pantsC, l.shoesC, fxv)
    }
    // Hats replace the hair, except on a clone without one.
    const gear = GEAR[kit.type]?.[kit.mut]
    if (l.hair >= 0 && !gear) this.hair[l.hair].add(t, o + S, hs, hs, hs, l.hairC, tc, fxv)
    faceUv[0] = expr
    faceUv[1] = LOOKS.length - 1 - l.face
    this.face.add(t, o + S, hs, hs, hs, faceUv, faceUv, fxv)
    if (gear) {
      for (let i = 0; i < 7; i++) (frames.head[i] = t[o + S + i]), (frames.torso[i] = t[o + i])
      if (gear.hand) hold(t, o + PART.FA_L * S, sy, frames.left)
    }
    if (weapon >= 0 || gear?.hand) hold(t, o + PART.FA_R * S, sy, frames.right)
    if (weapon >= 0) this.addWeapon(frames.right, weapon, hs * swordScale(kit.type), wx, wz, kit.mut)
    if (gear) this.addGear(frames, kit, scale, armed, wx, wz)
  }
  // The pieces a clone type wears, at the given head, torso and hand transforms.
  addGear(at, kit, scale, armed, wx, wz) {
    const gear = GEAR[kit.type]?.[kit.mut]
    if (!gear) return
    const { head, torso, hand } = gear
    const hs = scale * headSize(kit.w, kit.h)
    if (head) this.gear.head.add(at.head, 0, hs, hs, hs, head.a, head.b, fxv, head.id)
    if (torso) this.gear.torso.add(at.torso, 0, scale * kit.w, scale * kit.h, scale * kit.w, torso.a, torso.b, fxv, torso.id)
    if (!hand) return
    if (kit.type === 'boxer') {
      this.gear.hand.add(at.left, 0, hs, hs, hs, hand.a, hand.b, fxv, hand.id)
      this.gear.hand.add(at.right, 0, hs, hs, hs, hand.a, hand.b, fxv, hand.id)
    } else if (armed) {
      const k = Math.max(0.92 * scale, hs)
      this.gear.hand.add(aim(at.right, wx, wz), 0, k, k, k, hand.a, hand.b, fxv, hand.id)
    }
  }
  // Draws a weapon in a hand (position + quaternion), with the effect values of the last body.
  addWeapon(hand, weapon, s, wx, wz, mut = '') {
    const [a, b] = this.weaponColors[mut][weapon]
    this.weapons[weapon].add(aim(hand, wx, wz), 0, s, s, s, a, b, fxv)
  }
  setFx(flash, fade, glow, guard) {
    fxv[0] = flash
    fxv[1] = fade
    fxv[2] = glow
    fxv[3] = guard
  }

  flush() {
    for (const b of this.batches) b.flush()
  }
}
function diagonal(g) {
  g.rotateZ(0.72)
  // Keep the sash inside the torso's outline.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    p.setX(i, Math.max(-DIM.torsoW / 2 - 0.012, Math.min(DIM.torsoW / 2 + 0.012, p.getX(i))))
    p.setY(i, Math.max(-DIM.torsoH / 2, Math.min(DIM.torsoH / 2 + 0.01, p.getY(i))))
  }
  return g
}
