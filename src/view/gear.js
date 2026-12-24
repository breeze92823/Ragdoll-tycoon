// What makes each clone type recognisable: hats, bellies, gloves and weapons, plus the colours of
// the mutations. All pieces for one body spot share a geometry (one draw call for every clone on
// the map); `gid` says which type a vertex belongs to and the instance picks its own.
import { BoxGeometry, BufferAttribute, Color, ConeGeometry, CylinderGeometry, SphereGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MUT_KEYS, TYPE_KEYS } from '../sim/base.js'

// The cauldron's helper is drawn as one more type.
export const STIRRER = 'stirrer'
const IDS = Object.fromEntries([...TYPE_KEYS, STIRRER].map((k, i) => [k, i]))

// zone: 0 = colour A, 1 = colour B, 2 = dark A
function piece(type, geo, zone, x = 0, y = 0, z = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.translate(x, y, z)
  g.deleteAttribute('uv')
  const n = g.attributes.position.count
  g.setAttribute('zone', new BufferAttribute(new Float32Array(n).fill(zone), 1))
  g.setAttribute('gid', new BufferAttribute(new Float32Array(n).fill(IDS[type]), 1))
  return g
}
const box = (w, h, d) => new BoxGeometry(w, h, d)
const cyl = (top, bottom, h, n = 10) => new CylinderGeometry(top, bottom, h, n)
const turned = (g, x = 0, y = 0, z = 0) => g.rotateX(x).rotateY(y).rotateZ(z)

// Around the head's centre (the head is a 0.52 cube, +Z is the face).
const head = () =>
  mergeGeometries([
    // Boxer: padded headguard
    piece('boxer', box(0.62, 0.2, 0.62), 0, 0, 0.2, -0.01),
    piece('boxer', box(0.13, 0.42, 0.42), 0, 0.27, -0.02, -0.05),
    piece('boxer', box(0.13, 0.42, 0.42), 0, -0.27, -0.02, -0.05),
    piece('boxer', box(0.26, 0.07, 0.04), 1, 0, 0.2, 0.31),
    // Tall: a stovepipe hat on top of an already tall body
    piece('tall', cyl(0.46, 0.46, 0.06, 14), 0, 0, 0.27),
    piece('tall', cyl(0.31, 0.29, 0.62, 14), 0, 0, 0.6),
    piece('tall', cyl(0.305, 0.3, 0.13, 14), 1, 0, 0.37),
    // Sumo: topknot
    piece('sumo', box(0.57, 0.16, 0.57), 0, 0, 0.23, -0.02),
    piece('sumo', cyl(0.13, 0.09, 0.2, 8), 0, 0, 0.4, -0.08),
    piece('sumo', turned(cyl(0.08, 0.1, 0.34, 8), 1.35), 0, 0, 0.5, 0.02),
    piece('sumo', cyl(0.115, 0.115, 0.05, 8), 1, 0, 0.36, -0.08),
    // Spearman: wide straw hat
    piece('spearman', new ConeGeometry(0.66, 0.36, 14), 0, 0, 0.38),
    piece('spearman', cyl(0.67, 0.67, 0.035, 14), 2, 0, 0.19),
    piece('spearman', cyl(0.335, 0.36, 0.06, 14), 1, 0, 0.3),
    // Dwarf: horned helmet and a big beard
    piece('dwarf', cyl(0.24, 0.39, 0.26, 10), 1, 0, 0.3),
    piece('dwarf', box(0.08, 0.3, 0.05), 1, 0, 0.12, 0.31),
    piece('dwarf', turned(new ConeGeometry(0.09, 0.4, 7), 0, 0, -0.75), 2, 0.44, 0.42),
    piece('dwarf', turned(new ConeGeometry(0.09, 0.4, 7), 0, 0, 0.75), 2, -0.44, 0.42),
    piece('dwarf', box(0.58, 0.26, 0.2), 0, 0, -0.2, 0.22),
    piece('dwarf', turned(new ConeGeometry(0.27, 0.48, 6), Math.PI), 0, 0, -0.5, 0.22),
    // Medic: white cap with a cross
    piece('medic', cyl(0.4, 0.37, 0.22, 12), 0, 0, 0.32),
    piece('medic', box(0.2, 0.065, 0.05), 1, 0, 0.32, 0.38),
    piece('medic', box(0.065, 0.2, 0.05), 1, 0, 0.32, 0.38),
    // The cauldron's helper: pointed hat
    piece(STIRRER, cyl(0.5, 0.5, 0.05, 12), 0, 0, 0.26),
    piece(STIRRER, new ConeGeometry(0.32, 0.72, 10), 0, 0, 0.62),
    piece(STIRRER, cyl(0.3, 0.33, 0.09, 12), 1, 0, 0.32),
  ])

// Around the torso's centre (0.72 x 0.64 x 0.4).
const torso = () =>
  mergeGeometries([
    // Sumo: belly, and a mawashi with its apron
    piece('sumo', new SphereGeometry(0.44, 12, 8).scale(1, 0.86, 0.92), 0, 0, -0.04, 0.12),
    piece('sumo', cyl(0.46, 0.44, 0.2, 14).scale(1, 1, 0.82), 1, 0, -0.31, 0.02),
    piece('sumo', box(0.32, 0.34, 0.05), 1, 0, -0.46, 0.36),
    // Spearman: crossed spare spears on the back
    ...[1, -1].flatMap((s) => [
      piece('spearman', turned(cyl(0.028, 0.028, 1.25, 6), 0, 0, s * 0.6), 0, 0, 0.12, -0.27),
      piece('spearman', turned(new ConeGeometry(0.07, 0.2, 6), 0, 0, s * 0.6), 1, -s * 0.41, 0.72, -0.27),
    ]),
    // Medic: a large first-aid pack
    piece('medic', box(0.6, 0.6, 0.3), 0, 0, 0.04, -0.36),
    piece('medic', box(0.36, 0.11, 0.04), 1, 0, 0.06, -0.525),
    piece('medic', box(0.11, 0.36, 0.04), 1, 0, 0.06, -0.525),
    piece('medic', box(0.1, 0.62, 0.45), 1, 0.22, 0.03, 0),
    piece('medic', box(0.1, 0.62, 0.45), 1, -0.22, 0.03, 0),
  ])

// In the hand: weapons hang along -Y.
const hand = () =>
  mergeGeometries([
    piece('boxer', new SphereGeometry(0.235, 9, 7).scale(1, 1.1, 1.1), 0, 0, -0.1, 0.03),
    piece('boxer', cyl(0.15, 0.17, 0.13, 9), 1, 0, 0.12),
    piece('spearman', cyl(0.032, 0.032, 2.5, 6), 1, 0, -0.55),
    piece('spearman', turned(new ConeGeometry(0.1, 0.42, 4), Math.PI).scale(0.5, 1, 1), 0, 0, -2),
    piece('spearman', cyl(0.055, 0.055, 0.12, 6), 2, 0, -1.76),
    piece('dwarf', cyl(0.05, 0.05, 1.05, 7), 1, 0, -0.42),
    piece('dwarf', box(0.36, 0.38, 0.7), 0, 0, -1),
    piece('dwarf', box(0.4, 0.42, 0.1), 2, 0, -1, 0.27),
    piece('dwarf', box(0.4, 0.42, 0.1), 2, 0, -1, -0.27),
    piece('medic', cyl(0.1, 0.1, 0.5, 9), 0, 0, -0.42),
    piece('medic', cyl(0.107, 0.107, 0.26, 9), 1, 0, -0.5),
    piece('medic', cyl(0.018, 0.018, 0.34, 5), 2, 0, -0.82),
    piece('medic', cyl(0.13, 0.13, 0.05, 9), 2, 0, -0.14),
    piece(STIRRER, cyl(0.04, 0.04, 1.5, 6), 0, 0, -0.6),
    piece(STIRRER, box(0.24, 0.4, 0.07), 0, 0, -1.4),
  ])
export const GEAR_GEOMETRY = { head, torso, hand }

// Colours A and B per spot.
const COLORS = {
  boxer: { head: ['#e0262f', '#ffffff'], hand: ['#ef2b35', '#ffffff'] },
  tall: { head: ['#2b3350', '#4aa8ff'] },
  sumo: { head: ['#1c1a24', '#ff5a5a'], torso: ['#f6e3cb', '#33407c'] },
  spearman: { head: ['#e3bd6b', '#a8462f'], torso: ['#7a4a2a', '#dfe7f2'], hand: ['#eef3fb', '#7a4a2a'] },
  dwarf: { head: ['#d9672a', '#aeb8c8'], hand: ['#8f99ad', '#6b4128'] },
  medic: { head: ['#ffffff', '#e8323c'], torso: ['#ffffff', '#e8323c'], hand: ['#f2f6ff', '#e8323c'] },
  [STIRRER]: { head: ['#5a2f8f', '#ffc62e'], hand: ['#a8703f', '#a8703f'] },
}

const rgb = (hex) => {
  const c = new Color(hex)
  return [c.r, c.g, c.b]
}
// How far a mutation pulls every colour of a body toward its own.
const TINT = { giant: ['#8fe065', 0.16], frost: ['#a5e6ff', 0.66], shadow: ['#2f1258', 0.8], golden: ['#ffc21c', 0.76] }
const TINTS = Object.fromEntries(MUT_KEYS.map((k) => [k, { c: rgb(TINT[k][0]), k: TINT[k][1] }]))
export function tinted(color, mut) {
  const t = TINTS[mut]
  return t ? color.map((v, i) => v + (t.c[i] - v) * t.k) : color
}
// The same on a textured avatar: a multiplied colour and a little light of its own.
export const AVATAR_TINT = {
  '': { mul: [1, 1, 1], glow: [0, 0, 0] },
  giant: { mul: [0.86, 1, 0.8], glow: [0.01, 0.035, 0] },
  frost: { mul: [0.42, 0.78, 1], glow: [0.1, 0.28, 0.4] },
  shadow: { mul: [0.24, 0.12, 0.42], glow: [0.07, 0.01, 0.16] },
  golden: { mul: [1, 0.72, 0.16], glow: [0.36, 0.2, 0.01] },
}

// [type][mut][spot] = { id, a, b }, ready to be written into instance attributes.
export const GEAR = {}
for (const [type, spots] of Object.entries(COLORS)) {
  GEAR[type] = {}
  for (const mut of ['', ...MUT_KEYS]) {
    GEAR[type][mut] = {}
    for (const [spot, [a, b]] of Object.entries(spots)) GEAR[type][mut][spot] = { id: IDS[type], a: tinted(rgb(a), mut), b: tinted(rgb(b), mut) }
  }
}
// Which sword mesh a clone carries (-1 = none: its gear or fists) and how large.
export const swordOf = (type) => (!type || type === 'clone' || type === 'tall' ? 0 : -1)
export const swordScale = (type) => (type === 'tall' ? 1.28 : 1)
