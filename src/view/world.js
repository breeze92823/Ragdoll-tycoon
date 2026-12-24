// The scenery: ground, mountains, sky, light and the five bases. Static parts are merged;
// repeated moving parts (gates, machines) are instanced.
import { BackSide, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage, Fog, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, Quaternion, RGBADepthPacking, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import { FONT, MACHINES, WORLD } from '../config.js'
import { BASES, BOARD_SEG, hillHeight, worldX, worldZ } from '../sim/layout.js'
import { clamp, makeRng, TAU } from '../core/math.js'
import { Builder } from './builder.js'
import { cloudTexture, dirtTexture, grassTexture, upgradesTexture, woodTexture } from './textures.js'

const { halfW: W, halfD: D, gateHalf: G } = WORLD
const POST = '#5d3026'
const POST2 = '#6e3b2c'
const RAIL = '#b8662f'
const RAIL2 = '#a85a2b'
const OUTLINE = '#ffcf1f'
const SUN = new Vector3(0.55, 1, 0.38).normalize()

// Shadow material for instanced meshes (same reason: never shared with plain or skinned ones).
export const instancedDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })

const m4 = new Matrix4()
const v3 = new Vector3()
const s3 = new Vector3()
const q4 = new Quaternion()
const UP = new Vector3(0, 1, 0)
const NIGHT_FOG = new Color('#1c2a4e')
const MOON = new Color('#9fb4ff')

// Smooth pseudo-noise around the ring (periodic in angle).
function ringNoise(seed) {
  const r = makeRng(seed)
  const w = Array.from({ length: 9 }, (_, i) => [i < 4 ? 2 + i : 5 + i * 3, r() * TAU, 1 / (1 + i * 0.6)])
  return (a) => w.reduce((s, [f, p, k]) => s + Math.sin(a * f + p) * k, 0) / 3
}

function mountains() {
  const SEG = 216
  const radii = [88, 94, 101, 109, 118, 127, 135, 142, 149, 156, 163, 170, 177, 184, 192, 202, 216, 240]
  const n1 = ringNoise(5)
  const n2 = ringNoise(8)
  const rnd = makeRng(3)
  const pos = []
  const col = []
  const grid = []
  const c = new Color()
  const shade = new Color()
  const grassA = new Color('#3fa24c')
  const grassB = new Color('#58a86a')
  const earth = new Color('#6f6163')
  const rockA = new Color('#8794ae')
  const rockB = new Color('#6b7899')
  const snow = new Color('#f7fbff')
  for (let j = 0; j < radii.length; j++) {
    grid.push([])
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * TAU
      const r = radii[j]
      const hill = hillHeight(r) * (1 + 0.35 * n2(a))
      const t = clamp((r - 128) / 62, 0, 1)
      const peak = 47 + 27 * n1(a) + 15 * n2(a * 2)
      const jag = j > 5 && j < 16 ? (rnd() - 0.5) * 9 * Math.min(1, t * 2.5) : (rnd() - 0.5) * (j > 2 ? 0.7 : 0)
      const fall = r > 194 ? (r - 194) * 0.6 : 0
      grid[j].push([Math.sin(a + (j > 5 ? (rnd() - 0.5) * 0.018 : 0)) * r, j === 0 ? -0.12 : hill + peak * t ** 0.85 + jag - fall, Math.cos(a) * r])
    }
  }
  const tri = (p, q, r) => {
    const y = (p[1] + q[1] + r[1]) / 3
    const rad = Math.hypot((p[0] + q[0] + r[0]) / 3, (p[2] + q[2] + r[2]) / 3)
    const k = rnd()
    for (const v of [p, q, r]) {
      // Colours blend from vertex to vertex: grass, a band of bare earth, rock. Snow keeps hard edges.
      const d = Math.hypot(v[0], v[2]) + 3.5 * Math.sin(v[0] * 0.21) + 3 * Math.sin(v[2] * 0.17 + 1)
      if (rad < 128) c.copy(grassA).lerp(grassB, clamp((d - 94) / 30, 0, 1) * 0.85)
      else c.copy(grassB).lerp(earth, clamp((d - 129) / 6, 0, 1)).lerp(shade.copy(rockA).lerp(rockB, k), clamp((d - 137) / 8, 0, 1))
      const line = 50 + 6 * Math.sin(p[0] * 0.13) + 5 * Math.sin(p[2] * 0.17)
      if (y > line) c.copy(snow).lerp(rockA, k * 0.08)
      pos.push(v[0], v[1], v[2])
      col.push(c.r, c.g, c.b)
    }
  }
  for (let j = 0; j < radii.length - 1; j++)
    for (let i = 0; i < SEG; i++) {
      const a = grid[j][i]
      const b = grid[j][(i + 1) % SEG]
      const d = grid[j + 1][i]
      const e = grid[j + 1][(i + 1) % SEG]
      if ((i + j) % 2) tri(a, d, b), tri(b, d, e)
      else tri(a, d, e), tri(a, e, b)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.computeVertexNormals()
  return g
}

function sky() {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { map: { value: cloudTexture() }, time: { value: 0 }, sun: { value: SUN }, night: { value: 0 } },
    vertexShader: `varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform sampler2D map; uniform float time; uniform float night; uniform vec3 sun; varying vec3 d;
      void main(){
        vec3 n = normalize(d);
        float h = max(n.y, 0.0);
        vec3 col = mix(vec3(0.50, 0.80, 1.0), vec3(0.05, 0.40, 0.98), smoothstep(0.0, 0.55, h));
        vec2 p = n.xz / (h + 0.16);
        // Long wispy streaks: the noise is stretched along one direction.
        float a = texture2D(map, p * vec2(0.05, 0.19) + vec2(time * 0.0012, 0.0)).r;
        float b = texture2D(map, p * vec2(0.11, 0.52) + vec2(0.3 + time * 0.002, 0.1)).r;
        float cloud = smoothstep(0.53, 0.80, a * 0.72 + b * 0.36) * smoothstep(0.02, 0.2, h);
        col = mix(col, vec3(1.0), cloud * 0.85);
        float s = max(dot(n, sun), 0.0);
        col += vec3(1.0, 0.9, 0.65) * (pow(s, 700.0) + pow(s, 30.0) * 0.14);
        vec3 dark = mix(vec3(0.05, 0.09, 0.24), vec3(0.01, 0.02, 0.08), smoothstep(0.0, 0.5, h)) + cloud * 0.05 + vec3(0.5, 0.6, 0.9) * (smoothstep(0.9994, 0.9997, s) + pow(s, 60.0) * 0.12);
        gl_FragColor = vec4(mix(col, dark, night), 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

// Fence, posts, chest and board frame of one base. grow > 0 builds the outline hull.
function buildFence(b, B, grow = 0, rnd = makeRng(b.index + 40)) {
  const flat = grow > 0 ? OUTLINE : null
  const side = (u0, v0, u1, v1, startPost, endPost) => {
    const len = Math.hypot(u1 - u0, v1 - v0)
    const n = Math.max(1, Math.round(len / 2.05))
    const ax = worldX(b, u0, v0), az = worldZ(b, u0, v0), bx = worldX(b, u1, v1), bz = worldZ(b, u1, v1)
    const yaw = -Math.atan2(bz - az, bx - ax)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      if ((i === 0 && !startPost) || (i === n && !endPost)) continue
      const big = (i === 0 && startPost === 2) || (i === n && endPost === 2)
      const w = big ? 0.5 : 0.3
      const h = big ? 1.8 : 1.42
      const x = ax + (bx - ax) * t
      const z = az + (bz - az) * t
      B.box(x, h / 2 - 0.05, z, w, h + 0.1, w, yaw, flat ?? (i % 2 ? POST : POST2), { grow })
      B.cap(x, h - 0.02, z, w * 1.35, w * 0.62, yaw, flat ?? '#7a4430', grow)
    }
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      for (let k = 0; k < 3; k++) {
        const roll = (rnd() - 0.5) * 0.024
        B.box(ax + (bx - ax) * t, 0.34 + k * 0.38, az + (bz - az) * t, len / n, 0.2, 0.1, yaw, flat ?? (rnd() < 0.5 ? RAIL : RAIL2), { roll, grow })
      }
    }
  }
  side(-W, -D, W, -D, 2, 2)
  side(-W, -D, -W, D, 0, 0)
  side(W, -D, W, D, 0, 0)
  side(-W, D, -G - 0.3, D, 2, 0)
  side(G + 0.3, D, W, D, 0, 2)
  for (const s of [-1, 1]) {
    const x = worldX(b, s * (G + 0.32), D)
    const z = worldZ(b, s * (G + 0.32), D)
    B.box(x, 1.15, z, 0.66, 2.4, 0.66, b.yaw, flat ?? POST, { grow })
    B.box(x, 0.16, z, 0.82, 0.32, 0.82, b.yaw, flat ?? '#4b261f', { grow })
    B.cap(x, 2.33, z, 0.95, 0.5, b.yaw, flat ?? '#7a4430', grow)
  }
}

function buildChest(b, B) {
  const yaw = b.yaw + Math.PI
  const cx = worldX(b, WORLD.chest.u, WORLD.chest.v)
  const cz = worldZ(b, WORLD.chest.u, WORLD.chest.v)
  const at = (x, y, z, w, h, d, col, o) => B.box(cx + Math.cos(yaw) * x + Math.sin(yaw) * z, y, cz - Math.sin(yaw) * x + Math.cos(yaw) * z, w, h, d, yaw, col, o)
  at(0, 0.36, 0, 1.6, 0.62, 1.0, '#a9683a')
  // Rounded lid from stacked slabs
  at(0, 0.76, 0, 1.6, 0.18, 1.0, '#b97543')
  at(0, 0.92, 0, 1.6, 0.16, 0.86, '#b97543')
  at(0, 1.05, 0, 1.6, 0.12, 0.6, '#c28150')
  for (const s of [-0.52, 0.52]) {
    at(s, 0.38, 0, 0.17, 0.72, 1.08, '#2f3350')
    at(s, 0.78, 0, 0.17, 0.2, 1.08, '#2f3350')
    at(s, 0.94, 0, 0.17, 0.18, 0.93, '#2f3350')
    at(s, 1.08, 0, 0.17, 0.12, 0.66, '#2f3350')
  }
  at(0, 0.62, 0.53, 0.3, 0.36, 0.08, '#ffc62e')
  at(0, 0.6, 0.575, 0.08, 0.14, 0.02, '#4a2f10')
  for (const x of [-0.78, 0.78]) for (const z of [-0.48, 0.48]) at(x, 0.09, z, 0.2, 0.18, 0.2, '#ffc62e')
}

function buildBoardFrame(b, B) {
  const x0 = worldX(b, BOARD_SEG[0], BOARD_SEG[1]), z0 = worldZ(b, BOARD_SEG[0], BOARD_SEG[1])
  const x1 = worldX(b, BOARD_SEG[2], BOARD_SEG[3]), z1 = worldZ(b, BOARD_SEG[2], BOARD_SEG[3])
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  // Faces the middle of the base.
  const yaw = Math.atan2(b.cx - cx, b.cz - cz)
  const at = (x, y, z, w, h, d, col, o) => B.box(cx + Math.cos(yaw) * x + Math.sin(yaw) * z, y, cz - Math.sin(yaw) * x + Math.cos(yaw) * z, w, h, d, yaw, col, o)
  at(-2.6, 1.75, 0, 0.36, 3.6, 0.4, '#4b2720')
  at(2.6, 1.75, 0, 0.36, 3.6, 0.4, '#4b2720')
  at(0, 2.05, -0.05, 5.0, 2.55, 0.18, '#7a4630')
  at(0, 3.58, 0.05, 6.0, 0.26, 1.0, '#5a3026')
  at(0, 3.8, -0.02, 5.6, 0.22, 0.6, '#4b2720')
  return { cx, cz, yaw }
}

export class World {
  constructor(scene, sim) {
    this.sim = sim
    this.scene = scene
    scene.fog = new Fog('#8ec6ee', 55, 330)

    this.hemi = new HemisphereLight('#dcefff', '#6f8f62', 1.75)
    this.sun = new DirectionalLight('#fff1d8', 2.5)
    this.sun.position.copy(SUN).multiplyScalar(60)
    const sc = this.sun.shadow.camera
    sc.left = sc.bottom = -27
    sc.right = sc.top = 27
    sc.near = 10
    sc.far = 130
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.04
    scene.add(this.hemi, this.sun, this.sun.target)

    this.skyMat = sky()
    const dome = new Mesh(new SphereGeometry(200, 32, 16), this.skyMat)
    dome.frustumCulled = false
    dome.renderOrder = 10 // after opaque: only uncovered pixels run the cloud shader
    scene.add(dome)

    // Ground
    const disc = new CircleGeometry(96, 56)
    disc.rotateX(-Math.PI / 2)
    const uv = disc.attributes.uv
    const p = disc.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 5.2, p.getZ(i) / 5.2)
    this.ground = new Mesh(disc, new MeshLambertMaterial({ map: grassTexture() }))
    this.ground.receiveShadow = true
    scene.add(this.ground)
    const hills = new Mesh(mountains(), new MeshLambertMaterial({ vertexColors: true }))
    hills.frustumCulled = false
    scene.add(hills)
    this.buildScatter(scene)

    const wood = woodTexture()
    this.woodMat = new MeshLambertMaterial({ map: wood, vertexColors: true })
    const paths = new Builder()
    const boards = new Builder()
    for (const b of BASES) {
      const B = new Builder()
      buildFence(b, B)
      buildChest(b, B)
      const f = buildBoardFrame(b, B)
      const mesh = new Mesh(B.geometry(), this.woodMat)
      mesh.castShadow = mesh.receiveShadow = true
      scene.add(mesh)
      const cs = Math.cos(f.yaw), sn = Math.sin(f.yaw)
      const at = (x, y) => [f.cx + cs * x + sn * 0.1, y, f.cz - sn * x + cs * 0.1]
      boards.quad(at(-2.38, 0.86), at(2.38, 0.86), at(2.38, 3.24), at(-2.38, 3.24), sn, 0, cs, '#ffffff')
      this.buildPath(b, paths)
    }
    const pathMesh = new Mesh(paths.geometry(), new MeshLambertMaterial({ map: dirtTexture(), vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
    pathMesh.receiveShadow = true
    scene.add(pathMesh)
    scene.add(new Mesh(boards.geometry(), new MeshBasicMaterial({ map: upgradesTexture(FONT), vertexColors: true })))

    // Yellow outline: a slightly larger back-facing hull around my own fence.
    const hull = new Builder()
    buildFence(BASES[0], hull, 0.024)
    this.outlineMat = new MeshBasicMaterial({ color: OUTLINE, side: BackSide })
    scene.add(new Mesh(hull.geometry(), this.outlineMat))

    this.buildGates(scene)
    this.buildMachines(scene)
    this.buildPad(scene)
  }

  buildScatter(scene) {
    // Bushes and boulders where the hills begin: a natural edge to the walkable land.
    const rnd = makeRng(12)
    const B = new Builder()
    for (let i = 0; i < 170; i++) {
      const a = rnd() * TAU
      const r = 92.5 + rnd() * 14
      const x = Math.sin(a) * r
      const z = Math.cos(a) * r
      const y = hillHeight(r)
      const s = 0.7 + rnd() * 1.6
      if (rnd() < 0.55) {
        B.box(x, y + s * 0.3, z, s * 1.5, s * 0.9, s * 1.3, rnd() * 3, rnd() < 0.5 ? '#2f8a45' : '#3b9a4c', { taper: 0.7 })
        B.box(x + s * 0.7, y + s * 0.2, z + s * 0.2, s, s * 0.7, s, rnd() * 3, '#2a7c3f', { taper: 0.7 })
      } else B.box(x, y + s * 0.2, z, s * 1.3, s * 0.95, s * 1.1, rnd() * 3, rnd() < 0.5 ? '#8c96a8' : '#767f94', { taper: 0.62, roll: (rnd() - 0.5) * 0.4 })
    }
    const g = B.geometry()
    g.deleteAttribute('uv')
    scene.add(new Mesh(g, new MeshLambertMaterial({ vertexColors: true })))
  }

  buildPath(b, B) {
    // A T: the stem runs from the gate, the bar crosses the back. Darker rim underneath.
    const rect = (u0, v0, u1, v1, y, col) => {
      const at = (u, v) => [worldX(b, u, v), y, worldZ(b, u, v)]
      const k = 0.2
      B.quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), 0, 1, 0, col)
      const n = B.u.length
      const set = (i, u, v) => ((B.u[n - 8 + i * 2] = u * k), (B.u[n - 7 + i * 2] = v * k))
      set(0, u0, v0)
      set(1, u1, v0)
      set(2, u1, v1)
      set(3, u0, v1)
    }
    const e = 0.32
    if (b.index === 0) {
      const y = 0.006
      const o = e + 0.07
      rect(-2.2 - o, -6.1, 2.2 + o, D + 1.6, y, '#ffe04a')
      rect(-8 - o, -12.2 - o, 8 + o, -6.1 + o, y, '#ffe04a')
    }
    rect(-2.2 - e, -6.1, 2.2 + e, D + 1.6, 0.012, '#7f6f66')
    rect(-8 - e, -12.2 - e, 8 + e, -6.1 + e, 0.012, '#7f6f66')
    rect(-2.2, -6.1, 2.2, D + 1.6, 0.02, '#ffffff')
    rect(-8, -12.2, 8, -6.1, 0.02, '#ffffff')
  }

  buildGates(scene) {
    // One leaf, hinged at x = 0, reaching +x. Instanced twice per base.
    const B = new Builder()
    const L = G - 0.04
    for (let i = 0; i < 6; i++) {
      const x = 0.2 + (i * (L - 0.24)) / 5
      const h = 1.5 + (i % 2 ? 0.12 : 0) + (i === 2 || i === 3 ? 0.08 : 0)
      B.box(x, h / 2 + 0.12, 0, 0.35, h, 0.1, 0, i % 2 ? '#9c4f2b' : '#8a4427')
      B.cap(x, h + 0.1, 0, 0.3, 0.14, 0, '#8a4427')
    }
    for (const y of [0.45, 1.28]) {
      B.box(L / 2, y, 0.08, L, 0.16, 0.07, 0, '#2d3248')
      B.box(L / 2, y, -0.08, L, 0.16, 0.07, 0, '#2d3248')
    }
    B.box(L / 2, 0.86, 0.075, 2.0, 0.13, 0.05, 0, '#2d3248', { roll: 0.38 })
    B.box(L / 2, 0.86, -0.075, 2.0, 0.13, 0.05, 0, '#2d3248', { roll: 0.38 })
    const geo = B.geometry()
    this.leaves = new InstancedMesh(geo, this.woodMat.clone(), BASES.length * 2) // own material: sharing one with plain meshes makes three re-resolve shaders every draw
    this.leaves.instanceMatrix.setUsage(DynamicDrawUsage)
    this.leaves.castShadow = true
    this.leaves.frustumCulled = false
    scene.add(this.leaves)
    this.gateShown = new Float32Array(BASES.length).fill(-1)
    this.gateSpring = new Float32Array(BASES.length)
  }
  updateGates(time) {
    let dirty = false
    for (let i = 0; i < BASES.length; i++) {
      const p = this.sim.gates[i].p
      if (p === this.gateShown[i]) continue
      this.gateShown[i] = p
      dirty = true
      const b = BASES[i]
      // Heavy swing: eases in, overshoots a touch at the end.
      const e = p * p * (3 - 2 * p) + Math.sin(p * Math.PI) * 0.05 * (this.sim.gates[i].want ? 1 : -1)
      const a = e * WORLD.gateOpenAngle
      for (const s of [-1, 1]) {
        const x = worldX(b, s * G, D)
        const z = worldZ(b, s * G, D)
        // Leaf direction in base space: (-s cos a, sin a), as world yaw for a +x mesh.
        const du = -s * Math.cos(a)
        const dv = Math.sin(a)
        const dx = b.rx * du + b.fx * dv
        const dz = b.rz * du + b.fz * dv
        q4.setFromAxisAngle(UP, -Math.atan2(dz, dx))
        m4.compose(v3.set(x, 0, z), q4, s3.set(1, 1, 1))
        this.leaves.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m4)
      }
    }
    if (dirty) this.leaves.instanceMatrix.needsUpdate = true
  }

  buildMachines(scene) {
    // [radius, height, centre y, colour, build order]
    this.machineParts = [
      [1.45, 0.24, 0.12, '#26f06a', 0],
      [1.33, 0.18, 0.32, '#20264a', 1],
      [1.2, 0.08, 0.42, '#3f62c9', 1],
      [1.33, 0.2, 3.02, '#20264a', 3],
      [1.55, 0.46, 3.34, '#c4c8de', 4],
      [0.86, 0.34, 3.7, '#26f06a', 5],
      [0.26, 0.34, 3.98, '#ffffff', 6],
    ]
    const n = this.machineParts.length * BASES.length
    const mat = new MeshLambertMaterial()
    mat.onBeforeCompile = (s) => {
      // Saturated green parts glow.
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        float g = step(0.75, diffuseColor.g) * step(diffuseColor.r, 0.3);
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.15, g);
        #include <opaque_fragment>`)
    }
    this.machine = new InstancedMesh(new CylinderGeometry(1, 1, 1, 26), mat, n)
    this.machine.castShadow = true
    this.leaves.customDepthMaterial = this.machine.customDepthMaterial = instancedDepth
    this.machine.frustumCulled = false
    this.machine.instanceMatrix.setUsage(DynamicDrawUsage)
    const c = new Color()
    for (let i = 0; i < n; i++) this.machine.setColorAt(i, c.set(this.machineParts[i % this.machineParts.length][3]))
    scene.add(this.machine)
    this.glass = new InstancedMesh(new CylinderGeometry(1.2, 1.2, 2.56, 26, 1, true), new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `varying vec3 n; varying vec3 v; varying float h;
        void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); v = normalize(-p.xyz); h = uv.y; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec3 n; varying vec3 v; varying float h;
        void main(){ float f = 1.0 - abs(dot(normalize(n), normalize(v)));
          float streak = smoothstep(0.55, 0.6, abs(n.x)) * smoothstep(0.75, 0.7, abs(n.x));
          float a = 0.13 + pow(f, 2.5) * 0.5 + streak * 0.18 + (1.0 - h) * 0.07;
          gl_FragColor = vec4(mix(vec3(0.62, 0.78, 1.0), vec3(1.0), f * 0.6 + streak), a);
          #include <colorspace_fragment>
        }`,
    }), BASES.length)
    this.glass.frustumCulled = false
    this.glass.renderOrder = 12
    this.glass.instanceMatrix.setUsage(DynamicDrawUsage)
    scene.add(this.glass)
    this.machineShown = new Float32Array(BASES.length).fill(-2)
    this.landed = 0
    this.onPartLand = null
  }
  // Animation of one part while the machine assembles: 0 hidden .. 1 in place.
  partPose(buildT, order) {
    if (buildT < 0) return { y: 0, s: 1, t: 1 }
    const t = clamp((buildT - order * 0.29) / 0.42, 0, 1)
    if (t <= 0) return { y: 0, s: 0, t }
    // Drop, then one small bounce
    const y = t < 0.6 ? 7 * (1 - (t / 0.6) ** 2) : 0.55 * Math.sin(((t - 0.6) / 0.4) * Math.PI) * (1 - t)
    return { y, s: 1 + (t > 0.6 ? 0.14 * Math.sin(((t - 0.6) / 0.4) * Math.PI) : 0), t }
  }
  updateMachines() {
    let dirty = false
    const P = this.machineParts
    for (let i = 0; i < BASES.length; i++) {
      const m = this.sim.machines[i]
      const key = m.built ? 1000 : m.buildT
      if (key === this.machineShown[i]) continue
      this.machineShown[i] = key
      dirty = true
      const b = BASES[i]
      const x = worldX(b, WORLD.machine.u, WORLD.machine.v)
      const z = worldZ(b, WORLD.machine.u, WORLD.machine.v)
      const hidden = !m.built && m.buildT < 0
      q4.identity()
      for (let k = 0; k < P.length; k++) {
        const a = this.partPose(m.built ? -1 : m.buildT, P[k][4])
        const s = hidden ? 0 : a.s
        m4.compose(v3.set(x, P[k][2] + a.y, z), q4, s3.set(P[k][0] * s, P[k][1] * (s ? 1 / s : 0), P[k][0] * s))
        this.machine.setMatrixAt(i * P.length + k, m4)
        if (i === 0 && !m.built && a.t >= 0.6 && this.landed <= P[k][4]) {
          this.landed = P[k][4] + 1
          this.onPartLand?.(x, P[k][2], z, P[k][4])
        }
      }
      const a = this.partPose(m.built ? -1 : m.buildT, 2)
      const s = hidden ? 0 : a.s
      m4.compose(v3.set(x, 1.68 + a.y, z), q4, s3.set(s, s, s))
      this.glass.setMatrixAt(i, m4)
      if (i === 0 && !m.built && a.t >= 0.6 && this.landed === 2) {
        this.landed = 3
        this.onPartLand?.(x, 1.5, z, 2)
      }
    }
    if (dirty) this.machine.instanceMatrix.needsUpdate = this.glass.instanceMatrix.needsUpdate = true
  }

  buildPad(scene) {
    const b = BASES[0]
    this.pad = new InstancedMesh(new CylinderGeometry(1, 1.06, 1, 32), new MeshLambertMaterial({ emissive: '#1b1b00' }), 2)
    const c = new Color()
    this.pad.setColorAt(0, c.set('#ffcf2e'))
    this.pad.setColorAt(1, c.set('#33ff66'))
    this.padX = worldX(b, WORLD.pad.u, WORLD.pad.v)
    this.padZ = worldZ(b, WORLD.pad.u, WORLD.pad.v)
    scene.add(this.pad)
  }
  updatePad(time, show) {
    this.pad.visible = show
    if (!show) return
    const pulse = 1 + 0.03 * Math.sin(time * 5)
    q4.identity()
    this.pad.setMatrixAt(0, m4.compose(v3.set(this.padX, 0.1, this.padZ), q4, s3.set(1.1, 0.2, 1.1)))
    this.pad.setMatrixAt(1, m4.compose(v3.set(this.padX, 0.17, this.padZ), q4, s3.set(0.93 * pulse, 0.22, 0.93 * pulse)))
    this.pad.instanceMatrix.needsUpdate = true
  }

  toggleNight() {
    this.nightTarget = this.nightTarget ? 0 : 1
  }
  blendNight(dt) {
    const t = this.nightTarget ?? 0
    if (this.night === t) return
    const n = (this.night = clamp((this.night ?? 0) + Math.sign(t - (this.night ?? 0)) * (dt / 2.5), 0, 1))
    this.skyMat.uniforms.night.value = n
    this.scene.fog.color.set('#8ec6ee').lerp(NIGHT_FOG, n)
    this.sun.color.set('#fff1d8').lerp(MOON, n)
    this.sun.intensity = 2.5 - 1.7 * n
    this.hemi.intensity = 1.75 - 1.0 * n
  }

  setShadows(size) {
    this.sun.castShadow = size > 0
    if (size && this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
    }
  }

  update(time, x, z, showPad, dt = 0) {
    this.blendNight(dt)
    this.skyMat.uniforms.time.value = time
    // Snap the shadow box to whole texels so edges do not shimmer while moving.
    const texel = 54 / (this.sun.shadow.mapSize.x || 1024)
    const sx = Math.round(x / texel) * texel
    const sz = Math.round(z / texel) * texel
    this.sun.target.position.set(sx, 0, sz)
    this.sun.position.set(sx + SUN.x * 60, SUN.y * 60, sz + SUN.z * 60)
    this.sun.target.updateMatrixWorld()
    this.updateGates(time)
    this.updateMachines()
    this.updatePad(time, showPad)
  }
}
export const BUILD_TIME = MACHINES.basic.buildAnim
