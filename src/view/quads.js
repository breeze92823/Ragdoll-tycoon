// One instanced mesh of textured quads: camera-facing sprites, ground decals, bars and text.
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three'

export class Quads {
  constructor(scene, texture, cap, { depthTest = true, order = 20 } = {}) {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const attr = (name, n) => {
      const a = new InstancedBufferAttribute(new Float32Array(cap * n), n)
      a.setUsage(DynamicDrawUsage)
      g.setAttribute(name, a)
      return a
    }
    this.pos = attr('iPos', 4) // xyz, rotation
    this.size = attr('iSize', 4) // width, height, offset x, offset y (world units on the camera plane)
    this.uv = attr('iUv', 4)
    this.col = attr('iCol', 4)
    this.mode = attr('iMode', 2) // flat on the ground, additive
    this.cap = cap
    this.n = 0
    this.geometry = g
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { map: { value: texture } },
      transparent: true,
      depthTest,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec4 iPos; attribute vec4 iSize; attribute vec4 iUv; attribute vec4 iCol; attribute vec2 iMode;
        varying vec2 vUv; varying vec4 vCol; varying float vAdd;
        void main(){
          float c = cos(iPos.w), s = sin(iPos.w);
          vec2 q = position.xy * iSize.xy;
          q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          vec4 mv;
          if (iMode.x > 0.5) mv = viewMatrix * vec4(iPos.x + q.x, iPos.y, iPos.z - q.y, 1.0);
          else { mv = viewMatrix * vec4(iPos.xyz, 1.0); mv.xy += q + iSize.zw; }
          gl_Position = projectionMatrix * mv;
          vUv = mix(iUv.xy, iUv.zw, position.xy + 0.5);
          vCol = iCol; vAdd = iMode.y;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying vec4 vCol; varying float vAdd;
        void main(){
          vec4 t = texture2D(map, vUv);
          float a = t.a * vCol.a;
          gl_FragColor = vec4(t.rgb * vCol.rgb * a, a * (1.0 - vAdd));
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    scene.add(this.mesh)
  }
  add(x, y, z, w, h, uv, r, g, b, a, rot = 0, flat = 0, add = 0, ox = 0, oy = 0) {
    const i = this.n
    if (i >= this.cap || a <= 0.004) return
    this.n++
    const p = this.pos.array
    p[i * 4] = x
    p[i * 4 + 1] = y
    p[i * 4 + 2] = z
    p[i * 4 + 3] = rot
    const s = this.size.array
    s[i * 4] = w
    s[i * 4 + 1] = h
    s[i * 4 + 2] = ox
    s[i * 4 + 3] = oy
    const u = this.uv.array
    u[i * 4] = uv[0]
    u[i * 4 + 1] = uv[1]
    u[i * 4 + 2] = uv[2]
    u[i * 4 + 3] = uv[3]
    const c = this.col.array
    c[i * 4] = r
    c[i * 4 + 1] = g
    c[i * 4 + 2] = b
    c[i * 4 + 3] = a
    this.mode.array[i * 2] = flat
    this.mode.array[i * 2 + 1] = add
  }
  flush() {
    this.geometry.instanceCount = this.n
    this.mesh.visible = this.n > 0
    if (this.n)
      for (const a of [this.pos, this.size, this.uv, this.col, this.mode]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, this.n * a.itemSize)
        a.needsUpdate = true
      }
    this.n = 0
  }
}
