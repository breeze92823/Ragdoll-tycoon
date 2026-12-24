// Draws the simulation: character bodies, labels, bars, decals, and the reaction to events.
import { Color, Matrix4, Vector3 } from 'three'
import { COARSE_POINTER, LIFE, LIVES, MACHINE, SIM, TEAMS, WEAPONS, WORLD } from '../config.js'
import { BASES, worldX, worldZ } from '../sim/layout.js'
import { ACT } from '../sim/fighter.js'
import { angleDiff, clamp, damp } from '../core/math.js'
import { Animator } from './animator.js'
import { Avatars } from './avatars.js'
import { CH, CharacterRenderer, forwardKinematics, PARTS, STRIDE } from './characters.js'
import { Notes, Particles, SPRITE, Trails } from './effects.js'
import { Labels, SPEECH } from './labels.js'
import { Ragdolls } from './ragdolls.js'
import { Bubbles } from './bubbles.js'
import { Remotes } from './remotes.js'
import { World } from './world.js'

const MAXF = SIM.maxFighters
const N = PARTS * STRIDE
const rgb = (h) => {
  const c = new Color(h)
  return [c.r, c.g, c.b]
}
const srgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)

export class Stage {
  constructor(scene, sim, camera, hud, audio, rig, preset) {
    Object.assign(this, { scene, sim, camera, hud, audio, rig })
    this.world = new World(scene, sim)
    this.chars = new CharacterRenderer(scene, 76)
    this.avatars = new Avatars(scene) // the player and the player's clones
    this.remotes = new Remotes(scene) // other players in a server room
    this.bubbles = new Bubbles(scene)
    this.hand = new Float32Array(7)
    this.particles = new Particles(scene)
    this.trails = new Trails(scene)
    this.notes = new Notes(scene)
    this.labels = new Labels(scene)
    this.ragdolls = new Ragdolls(sim, preset.ragdolls)
    this.anim = Array.from({ length: MAXF }, () => new Animator())
    this.parts = new Float32Array(MAXF * N)
    this.formParts = new Float32Array(N)
    this.formAnim = new Animator()
    this.show = Array.from({ length: MAXF }, () => ({ uid: 0, x: 0, y: 0, z: 0, yaw: 0, flash: 0, skip: 0 }))
    this.trailColors = Object.fromEntries(Object.entries(WEAPONS).map(([k, w]) => [k, rgb(w.trail)]))
    this.teamColors = TEAMS.map((t) => rgb(t.color))
    this.barColors = TEAMS.map((t) => srgb(t.color))
    this.time = 0
    this.fight = 0
    this.reviveTick = 0
    this.comboWindow = 2.4
    this.fx = 1

    this.ragdolls.onThud = (x, y, z, s) => {
      this.audio.play('thud', { x, z, vol: s })
      if (s > 0.4) this.particles.dust(x, z, 4 * s, 0.8)
    }
    this.world.onPartLand = (x, y, z, i) => {
      this.audio.play('part', { x, z, rate: 0.82 + i * 0.07, vary: 0.02 })
      this.particles.dust(x, z, 7, 1.9)
      this.particles.sparkle(x, y, z, 6, 0.5, 1, 0.6, 1)
      this.particles.ring(x, 0.08, z, 4.2, 0.5, 1, 0.6)
      this.rig.shake(0.09)
    }
    this.notes.onArrive = (v, i) => {
      this.audio.play('cash', { rate: 0.9 + Math.min(i, 10) * 0.075, vary: 0 })
      this.hud.cashBump()
    }
    this.buildLabels()
    // Nothing directly in the scene moves as a whole except the avatars.
    for (const o of scene.children) if (o.isMesh) (o.updateMatrix(), (o.matrixAutoUpdate = false))
  }

  buildLabels() {
    const L = this.labels
    this.baseLabels = BASES.map((b, i) => L.item({ x: worldX(b, 0, WORLD.halfD), z: worldZ(b, 0, WORLD.halfD), y: 3.5, lines: [[`base${i}`, i ? 1 : 1.35]], px: i ? 27 : 34, min: 6.5, max: i ? 75 : 100, priority: i ? 2 : 6, world: i ? 1.1 : 1.0 }))
    this.heroLabels = TEAMS.map((_, i) => (i ? L.item({ lines: [[`hero${i}`, 1]], px: 25, max: 30, priority: 3 }) : null))
    this.padLabel = L.item({ x: this.world.padX, z: this.world.padZ, y: 1.55, lines: [['machine', 1], ['free', 0.92]], px: 30, max: 60, priority: 8 })
    this.machineLabels = BASES.map((b, i) => L.item({ x: worldX(b, WORLD.machine.u, WORLD.machine.v), z: worldZ(b, WORLD.machine.u, WORLD.machine.v), y: 4.75, lines: [['capacity', 0.8], ['cap0', 1.25], ['clone', 0.8], ['uses', 0.66]], px: i ? 20 : 25, max: i ? 17 : 32, priority: i ? 1 : 5 }))
  }

  applyQuality(p) {
    this.world.setShadows(p.shadows)
    this.shadows = p.shadows > 0
    this.particles.scale = p.particles
    this.notes.perBurst = p.notes
    this.labels.maxNumbers = p.particles < 0.6 ? 9 : 16
    this.ragdolls.setLimit(p.ragdolls)
  }

  // Draws every material once, so no shader compiles during play.
  warm(renderer) {
    const undo = []
    // Pooled things get one tiny instance in view: drivers only prepare what really covers pixels.
    const p = new Vector3(0, 0, -3).applyMatrix4(this.camera.matrixWorld)
    const tiny = new Matrix4().compose(p, this.camera.quaternion, new Vector3(0.02, 0.02, 0.02))
    this.scene.traverse((o) => {
      if (!o.isMesh) return
      const g = o.geometry
      undo.push([o, o.visible, o.count, g.instanceCount, o.frustumCulled])
      o.visible = true
      o.frustumCulled = false
      if (o.isInstancedMesh && !o.count) {
        o.count = 1
        o.setMatrixAt(0, tiny)
        o.instanceMatrix.clearUpdateRanges()
        o.instanceMatrix.needsUpdate = true
        for (const k of ['iA', 'iB']) g.attributes[k]?.setXYZ(0, 1, 1, 1)
        if (g.attributes.iFx) g.attributes.iFx.setXYZW(0, 0, 1, 0, 0)
      }
      if (g.isInstancedBufferGeometry) {
        g.instanceCount = 1
        const a = g.attributes
        a.iPos.setXYZW(0, p.x, p.y, p.z, 0)
        a.iSize?.setXYZW(0, 0.02, 0.02, 0, 0)
        a.iUv?.setXYZW(0, 0, 0, 1, 1)
        a.iArc?.setXYZW(0, -0.1, 0.1, 0, 0.05)
        a.iCol.setXYZW(0, 1, 1, 1, 1)
        for (const k of Object.keys(a)) if (k[0] === 'i') {
          a[k].clearUpdateRanges()
          a[k].needsUpdate = true
        }
      }
    })
    const groups = [...[this.avatars.player, ...this.avatars.pool].map((a) => a.group), ...this.remotes.groups()]
    const shown = groups.map((g) => g.visible)
    groups.forEach((g) => (g.visible = true))
    renderer.shadowMap.needsUpdate = true
    renderer.render(this.scene, this.camera)
    for (const [o, v, n, c, f] of undo) {
      o.visible = v
      o.frustumCulled = f
      if (o.isInstancedMesh) o.count = n
      if (o.geometry.isInstancedBufferGeometry) o.geometry.instanceCount = c
    }
    groups.forEach((g, i) => (g.visible = shown[i]))
  }

  // --- Events -----------------------------------------------------------------------------
  handleEvents() {
    const { sim } = this
    for (let i = 0; i < sim.eventCount; i++) this.handle(sim.events[i])
    sim.eventCount = 0
  }
  near(x, z, r = 34) {
    return Math.hypot(x - sim0.x, z - sim0.z) < r
  }

  handle(e) {
    const { sim, particles: P, audio: A, hud, rig, labels } = this
    const { a, b, x, y, z } = e
    const me = sim.player
    const near = this.near(x, z)
    const at = { x, z }
    switch (e.type) {
      case 'windup':
        if (a.player) A.play(e.v === 2 ? 'swingHeavy' : 'swing', { rate: [1, 1.12, 0.92][e.v] })
        break
      case 'swing':
        if (near) this.trails.start(a, this.trailColors[a.weapon])
        if (!a.player) A.play(e.v === 2 ? 'swingHeavy' : 'swing', { ...at, vol: 0.6 })
        this.ragdolls.impulse(a.x + Math.sin(a.yaw) * 1.1, a.z + Math.cos(a.yaw) * 1.1, 1.8, Math.sin(a.yaw), Math.cos(a.yaw), e.v === 2 ? 5.5 : 3.2)
        break
      case 'hit': {
        // a = victim, b = attacker
        const mine = b.player
        this.show[a.id].flash = 1
        this.anim[a.id].hurt(e.v ? a.hurtDir : 0, e.flag)
        if (near) P.hit(x - e.dx * 0.3, y, z - e.dz * 0.3, e.dx, e.dz, mine || a.player ? 1 : 0.62, e.flag)
        A.play(e.flag ? 'hitHeavy' : 'hit', { ...at, vol: mine ? 1 : 0.6, boost: mine ? 2 : 0 })
        if (mine || (b.team === 0 && near)) labels.number(x, y + 0.5, z, e.v, e.flag && mine)
        if (mine) {
          const n = hud.hit()
          this.fight = 1
          if (n > 2) A.play('combo', { rate: 0.8 + Math.min(n, 18) * 0.05, vary: 0 })
          rig.shake(e.flag ? 0.17 : 0.075, e.dx * 0.6, e.dz * 0.6)
        }
        if (a.player) {
          this.fight = 1
          A.play('hurt', { boost: 2 })
          rig.shake(e.flag ? 0.24 : 0.12, e.dx, e.dz)
        }
        break
      }
      case 'blocked':
        if (near) P.ring(x, 1, z, 2, 1, 0.85, 0.3)
        A.play('block', at)
        break
      case 'limb':
        if (a.player || (b && b.player)) {
          hud.call(`${a.player ? 'You: ' : ''}<i>${e.text}</i>`)
          A.play('limb', { boost: 2 })
        }
        if (near) P.sparkle(x, y, z, 6, 1, 0.5, 0.3, 0.8)
        break
      case 'injured':
        if (a.player) hud.call('<i>You are injured!</i>')
        break
      case 'down':
        A.play('down', { ...at, boost: a.player ? 3 : 0 })
        if (near && Math.random() < 0.55 && !a.player) labels.say(a, (Math.random() * SPEECH.length) | 0)
        if (near) P.dust(x, z, 6)
        if (a.team === 0 && !a.player) hud.call('Your clone is down! <span style="color:#6dff74">Revive it!</span>')
        if (a.player) {
          A.dip(0.3, 1.2)
          rig.shake(0.3)
        }
        break
      case 'death':
        this.onDeath(e, near)
        break
      case 'cash':
        this.notes.burst(x, y, z, e.v, e.flag)
        if (e.flag) this.lastCash = e.v
        else hud.call(`Your clone eliminated <span style="color:${a.team < 0 ? '#ff7a72' : TEAMS[a.team].color}">${sim.nameOf(a)}</span> <span style="color:#6dff74">+$${e.v}</span>`)
        if (e.flag) hud.kill(sim.nameOf(a), e.v, sim.director.multi, a.lastFinish)
        break
      case 'multi':
        A.play('multi', { rate: 0.9 + e.v * 0.08, vary: 0 })
        break
      case 'streak':
        hud.setStreak(e.v)
        break
      case 'reviveStart':
        if (b.player) A.play('reviveTick', at)
        break
      case 'reviveStop':
        if (near) A.play('reviveStop', at)
        break
      case 'revived':
        this.anim[a.id].hurtT = 9
        P.ring(x, 0.1, z, 4.5, 0.35, 1, 0.55, 0.55)
        P.sparkle(x, 0.7, z, 16, 0.45, 1, 0.6, 1.2)
        P.spawn(SPRITE.GLOW, x, 1, z, 0, 0, 0, 2.5, 0.3, 0.4, 1, 0.6, { add: 1, grow: 9 })
        for (let i = 0; i < 4; i++) P.spawn(SPRITE.CROSS, x + (Math.random() - 0.5) * 1.2, 0.8, z + (Math.random() - 0.5) * 1.2, 0, 1.6 + Math.random(), 0, 0.32, 0.9, 0.45, 1, 0.6)
        A.play('revived', { ...at, boost: a.team === 0 ? 3 : 0 })
        if (a.team === 0) {
          hud.call(a.player ? '<span style="color:#6dff74">Back on your feet!</span>' : '<span style="color:#6dff74">Clone revived!</span>')
          if (near) rig.shake(0.1)
        }
        break
      case 'respawn':
        this.reset(a)
        P.poof(x, 0.8, z, 12, 0.85, 0.95, 1)
        P.ring(x, 0.1, z, 4, 1, 0.9, 0.4)
        A.play('respawn', at)
        break
      case 'home':
        this.reset(a)
        P.poof(x, 0.8, z, 12, 0.85, 0.95, 1)
        A.play('respawn', at)
        break
      case 'kick':
        P.hit(x, 0.5, z, e.dx, e.dz, 1, true)
        P.dust(x, z, 6, 1.5)
        A.play('kick', { ...at, boost: a.player ? 2 : 0 })
        this.ragdolls.impulse(x, z, 1.7, e.dx, e.dz, 9)
        if (a.player) rig.shake(0.16, e.dx, e.dz)
        break
      case 'jump':
        if (a.player) A.play('jump')
        P.dust(x, z, 3, 0.7)
        break
      case 'land':
        this.anim[a.id].landT = 0
        P.dust(x, z, 5, 1.1)
        A.play('thud', { ...at, vol: 0.4 })
        break
      case 'gateOpen':
      case 'gateClose':
        A.play('gateCreak', { ...at, rate: e.type === 'gateOpen' ? 1 : 0.88 })
        break
      case 'gateLatch':
        A.play('latch', at)
        if (near) P.dust(x, z, 6, 1.2)
        if (e.v === 0 && near) rig.shake(0.07)
        break
      case 'buildDone':
        P.ring(x, 0.1, z, 9, 0.4, 1, 0.5, 0.7)
        P.sparkle(x, 3.6, z, 26, 0.5, 1, 0.55, 1.6)
        P.sparkle(x, 1.5, z, 18, 1, 0.9, 0.4, 1.7)
        P.dust(x, z, 16, 3)
        A.play('built')
        A.dip(0.35, 1)
        rig.shake(0.2)
        hud.announce('CLONE MACHINE BUILT!', 'gold', '', 1.6)
        break
      case 'cloneOut':
        this.reset(a)
        if (near) {
          P.poof(x, 0.9, z, 9, 0.75, 1, 0.82)
          P.ring(x, 0.1, z, 3.2, 0.4, 1, 0.55)
          P.sparkle(x, 1.2, z, 7, 0.5, 1, 0.6)
        }
        A.play('pop', { ...at, boost: a.team === 0 ? 2 : 0 })
        break
      case 'brawlerIn':
        this.reset(a)
        if (near) P.poof(x, 0.7, z, 9)
        A.play('spawn', at)
        break
      case 'weapon':
        hud.announce(`New weapon: ${WEAPONS[e.text].name}!`, 'gold', '', 2.6)
        A.play('fanfare')
        A.dip(0.25, 1.8)
        P.sparkle(x, 1.6, z, 34, 1, 0.55, 0.95, 1.8)
        P.ring(x, 0.1, z, 7, 1, 0.5, 0.95, 0.7)
        rig.shake(0.12)
        break
      case 'goal':
        hud.announce('GOAL COMPLETE!', 'gold', `<em>+$${e.v}</em>`, 2.2)
        this.notes.burst(me.x, 2, me.z, e.v, true)
        A.play('fanfare')
        A.dip(0.3, 1.5)
        break
      case 'celebrate':
        hud.announce('BASE DEFENDED!', 'gold', '', 2.6)
        A.play('fanfare')
        A.dip(0.25, 1.8)
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * Math.PI * 2
          const c = [[1, 0.8, 0.2], [0.4, 1, 0.5], [1, 0.45, 0.8], [0.4, 0.75, 1]][i % 4]
          P.sparkle(x + Math.cos(t) * 2.4, 2.4, z + Math.sin(t) * 2.4, 12, ...c, 1.8)
        }
        break
    }
  }

  onDeath(e, near) {
    const { sim, particles: P, audio: A, hud, rig } = this
    const { a, b, x, y, z } = e
    const s = this.show[a.id]
    // A death on the very first tick has no drawn pose yet.
    if (s.uid !== a.uid) this.reset(a)
    a.wx = this.anim[a.id].pose[CH.WX]
    const dist = Math.hypot(x - sim.player.x, z - sim.player.z)
    if (dist < 60) this.ragdolls.add(a, this.parts, a.id * N, e.dx, e.dz, e.v, dist < 22)
    s.uid = 0
    a.lastFinish = e.flag
    const mine = b?.player
    if (near) {
      P.spawn(SPRITE.GLOW, x, y + 1, z, 0, 0, 0, 2, 0.16, 1, 0.95, 0.8, { add: 1, grow: 14 })
      P.ring(x, 0.1, z, mine ? 4.5 : 3, 1, 0.85, 0.5)
      P.poof(x, y + 0.8, z, mine ? 8 : 4)
      for (let i = P.count(mine ? 7 : 3); i--; ) P.spawn(SPRITE.STAR, x, 1.2, z, (Math.random() - 0.5) * 8 + e.dx * 3, 3 + Math.random() * 5, (Math.random() - 0.5) * 8 + e.dz * 3, 0.36, 0.8, 1, 0.82, 0.2, { gravity: 14, spin: 8 })
    }
    if (b || near) A.play('kill', { x, z, vol: mine ? 1 : 0.5, boost: mine ? 3 : 0 })
    if (mine) {
      rig.shake(0.27, e.dx, e.dz)
      A.dip(0.62, 0.25)
    }
    if (a.player) rig.shake(0.34, e.dx, e.dz)
    if (b) hud.feedLine(sim.nameOf(b), b.team, sim.nameOf(a), a.team)
  }

  // Puts a new or teleported character straight into place, so nothing slides across the map.
  reset(f) {
    const s = this.show[f.id]
    s.uid = f.uid
    s.x = f.x
    s.y = f.y
    s.z = f.z
    s.yaw = f.yaw
    s.flash = 0
    s.skip = 0
    this.anim[f.id].reset()
    forwardKinematics(this.anim[f.id].pose, s.x, s.y, s.z, s.yaw, this.parts, f.id * N)
  }

  // --- Frame -----------------------------------------------------------------------------------
  update(dt, paused) {
    const { sim } = this
    const me = sim.player
    sim0 = me
    this.time += dt
    if (!paused) this.handleEvents()
    const alpha = sim.alpha
    const cx = this.camera.position.x
    const cz = this.camera.position.z
    this.fight = Math.max(0, this.fight - dt / 6)

    this.avatars.begin()
    this.remotes.begin(this.camera)
    for (let i = 0; i < MAXF; i++) {
      const f = sim.fighters[i]
      if (!f.active || f.state === LIFE.DEAD) continue
      const s = this.show[i]
      if (s.uid !== f.uid) this.reset(f)
      s.x = f.px + (f.x - f.px) * alpha
      s.y = f.py + (f.y - f.py) * alpha
      s.z = f.pz + (f.z - f.pz) * alpha
      s.yaw += angleDiff(s.yaw, f.yaw) * damp(f.act === ACT.ATTACK ? 42 : 24, dt)
      s.flash = Math.max(0, s.flash - dt * 11)
      const d = Math.hypot(s.x - cx, s.z - cz)
      // Far characters animate every third frame; their position still moves every frame.
      s.skip += dt
      if (d < FULL_ANIM || (this.frame + i) % 3 === 0) {
        if (this.anim[i].update(f, s.skip) && d < 24 && f.grounded) {
          this.audio.play('foot', { x: s.x, z: s.z, vol: f.player ? 1.2 : 0.6, rate: f.sprinting ? 1.15 : 1 })
          if (f.sprinting) this.particles.dust(s.x, s.z, 1.6, 0.6)
        }
        s.skip = 0
      }
      forwardKinematics(this.anim[i].pose, s.x, s.y, s.z, s.yaw, this.parts, i * N)
      const p = this.anim[i].pose
      const guard = f.protect > 0.05 ? 0.55 + 0.45 * Math.sin(this.time * 14) : 0
      const expr = f.state === LIFE.DOWNED ? 2 : s.flash > 0.05 || f.stun > 0 ? 2 : f.act === ACT.ATTACK || f.ai.target >= 0 ? 1 : f.state === LIFE.INJURED ? 2 : 0
      const flash = s.flash > 0.35 ? s.flash * 0.85 : 0
      const glow = f.reviver >= 0 ? 0.6 : 0
      const armed = f.state !== LIFE.DOWNED && f.act !== ACT.REVIVE
      let av = null
      if (f.team === 0) av = f.player ? this.avatars.player : this.avatars.take(f.uid)
      else if (f.team > 0 && this.remotes.teams[f.team]) {
        if (this.remotes.culled(s.x, s.y, s.z)) continue
        av = this.remotes.get(f.team, f.kind === 'hero', f.uid, s.x, s.z)
      }
      if (av) {
        // Original look and movement; other poses only while something needs them.
        const act = f.act !== ACT.NONE || f.state === LIFE.DOWNED
        const fight = act ? 1 : this.anim[i].hurtT < 0.25 ? 0.6 : f.state === LIFE.INJURED ? 0.65 : 0
        const moving = Math.hypot(f.vx, f.vz) > 1
        av.pose(dt, f, s, this.parts, i * N, fight, f.act === ACT.ATTACK && moving ? 0 : 1)
        av.group.scale.setScalar(p[CH.SCALE])
        av.tint(flash, glow, guard)
        if (f.player && this.firstPerson) av.group.visible = false
        else if (av.swordOut(dt, f.act === ACT.ATTACK || f.act === ACT.KICK || f.hurtT < 0.5) && armed) {
          av.hand(this.hand)
          this.chars.setFx(flash, 1, glow, guard)
          this.chars.addWeapon(this.hand, WEAPONS[f.weapon].mesh, p[CH.SCALE] * 0.92, p[CH.WX], p[CH.WZ])
        }
        continue
      }
      this.chars.add(this.parts, i * N, f.look, f.team, armed ? WEAPONS[f.weapon].mesh : -1, p[CH.SCALE], flash, 1, glow, guard, expr, p[CH.WX], p[CH.WZ])
    }

    this.drawForming(dt)
    if (!paused) this.ragdolls.update(dt)
    for (const c of this.ragdolls.corpses) {
      if (!c.active) continue
      const av = c.team === 0 ? this.avatars.take(c) : c.team > 0 ? this.remotes.get(c.team, false, c, c.out[0], c.out[2]) : null
      if (av) {
        av.limp(c.out, 0)
        // Shrinks away instead of turning transparent: no extra shader to compile mid-fight.
        av.group.scale.setScalar(Math.max(0.01, c.fade ?? 1))
        av.tint(c.t < 0.07 ? 0.8 : 0)
        continue
      }
      this.chars.add(c.out, 0, c.look, c.team, WEAPONS[c.weapon].mesh, 1, c.t < 0.07 ? 0.8 : 0, c.fade ?? 1, 0, 0, 3, c.wx, 0)
    }
    this.chars.flush()
    this.avatars.end()
    this.remotes.end()
    this.bubbles.update(dt, (team) => {
      const f = sim.fighters[sim.teams[team].hero]
      return f.alive && !(f.player && this.firstPerson) ? this.show[f.id] : null
    })

    this.decals()
    this.particles.update(dt, this.camera)
    this.particles.quads.flush()
    this.trails.update(dt, alpha)
    const ms = this.show[me.id]
    this.notes.update(dt, ms.x, 1.2, ms.z, this.camera)
    this.frame++
  }

  // The clone taking shape inside the machine.
  drawForming(dt) {
    const { sim } = this
    for (let i = 0; i < BASES.length; i++) {
      const m = sim.machines[i]
      if (!m.built || m.progress <= 0.02) continue
      const b = BASES[i]
      const x = worldX(b, WORLD.machine.u, WORLD.machine.v)
      const z = worldZ(b, WORLD.machine.u, WORLD.machine.v)
      if (Math.hypot(x - this.camera.position.x, z - this.camera.position.z) > 55) continue
      const p = this.formAnim.pose
      p.fill(0)
      const t = m.progress
      p[CH.SCALE] = 0.55 + 0.45 * Math.min(1, t * 1.3)
      p[CH.SLZ] = 0.2
      p[CH.SRZ] = -0.2
      p[CH.HX] = 0.25 * (1 - t)
      forwardKinematics(p, x, 0.5 + 0.12 * Math.sin(this.time * 2.2 + i), z, b.yaw + Math.sin(this.time * 0.9) * 0.4, this.formParts, 0)
      const spark = Math.random() < dt * 5
      if (spark) this.particles.spawn(SPRITE.GLOW, x + (Math.random() - 0.5) * 1.6, 0.6, z + (Math.random() - 0.5) * 1.6, 0, 1.4, 0, 0.28, 1.3, 0.35, 1, 0.55, { add: 1 })
      const av = i === 0 ? this.avatars.take('forming') : null
      if (av) {
        av.locomote(dt, STILL)
        av.weight = 0
        av.group.visible = true
        av.group.position.set(x, 0.5 + 0.12 * Math.sin(this.time * 2.2), z)
        av.group.quaternion.setFromAxisAngle(UP, b.yaw + Math.sin(this.time * 0.9) * 0.4)
        av.group.scale.setScalar(p[CH.SCALE])
        av.tint(0, 1.5 * (1 - t) + 0.12)
        continue
      }
      this.chars.add(this.formParts, 0, TEAMS[i].look, i, -1, p[CH.SCALE], 0, clamp(0.12 + t * 1.05, 0, 1), 1.1 * (1 - t) + 0.12, 0, 0)
    }
  }

  // Ground marks: soft contact shadows, my ring, the pad's pulses, guide arrows.
  decals() {
    const { sim } = this
    const q = this.particles.quads
    for (let i = 0; i < MAXF; i++) {
      const f = sim.fighters[i]
      if (!f.active || f.state === LIFE.DEAD) continue
      const s = this.show[i]
      const down = f.state === LIFE.DOWNED
      const k = clamp(1 - s.y * 0.35, 0.3, 1)
      q.add(s.x, 0.034, s.z, (down ? 2 : 1.35) * k, (down ? 1.7 : 1.35) * k, SPRITE.BLOB, 0, 0.05, 0.02, (this.shadows ? 0.26 : 0.5) * k, 0, 1, 0)
      if (f.player) q.add(s.x, 0.045, s.z, 1.75, 1.75, SPRITE.RING, 1, 0.88, 0.2, 0.75, 0, 1, 0.4)
      else if (f.team === 0 && !down) q.add(s.x, 0.045, s.z, 1.45, 1.45, SPRITE.RING, 0.35, 1, 0.5, 0.42, 0, 1, 0.3)
      if (f.reviver >= 0) {
        const a = (this.time * 1.4) % 1
        q.add(s.x, 0.05, s.z, 1 + a * 2.2, 1 + a * 2.2, SPRITE.RING, 0.35, 1, 0.5, 1 - a, 0, 1, 0.6)
      }
    }
    for (const c of this.ragdolls.corpses) if (c.active && !this.shadows) q.add(c.out[0], 0.034, c.out[2], 1.5, 1.5, SPRITE.BLOB, 0, 0.05, 0.02, 0.3 * (c.fade ?? 1), 0, 1, 0)
    if (sim.director.stage === 'pad') {
      const { padX: x, padZ: z } = this.world
      for (let i = 0; i < 3; i++) {
        const a = (this.time * 0.55 + i / 3) % 1
        const d = 2.6 + a * 3
        q.add(x, 0.05, z, d, d, SPRITE.RING, 0.3, 1, 0.4, (1 - a) * 0.9, 0, 1, 0.6)
      }
      if (Math.random() < 0.2) this.particles.spawn(SPRITE.SPARK, x + (Math.random() - 0.5) * 2, 0.3, z + (Math.random() - 0.5) * 2, 0, 1.6, 0, 0.2, 0.9, 0.5, 1, 0.6, { add: 0.8, spin: 3 })
    }
  }

  // Everything drawn as text or bars; runs after the camera has moved.
  overlay(dt, w, h) {
    const { sim, labels: L } = this
    const me = this.show[sim.player.id]
    L.zones = this.hud.zones
    L.begin(this.camera, w, h)
    this.padLabel.show = sim.director.stage === 'pad'
    for (let i = 0; i < BASES.length; i++) {
      const m = sim.machines[i]
      const it = this.machineLabels[i]
      it.show = m.built
      if (!m.built) continue
      const n = sim.cloneCount(i)
      const full = n >= MACHINE.capacity
      it.lines[1][0] = CAP[n]
      it.lines[2][0] = full ? 'full' : 'clone'
      if (!full && it.alpha > 0.3) L.bar(it.x, 4.5, it.z, 112, 13, m.progress, GREEN, it.alpha)
    }
    for (let i = 1; i < TEAMS.length; i++) {
      const f = sim.fighters[sim.teams[i].hero]
      const s = this.show[f.id]
      const it = this.heroLabels[i]
      it.show = f.alive
      it.x = s.x
      it.z = s.z
      it.y = s.y + (f.state === LIFE.DOWNED ? 1.35 : 2.55)
    }
    for (let i = 0; i < MAXF; i++) {
      const f = sim.fighters[i]
      if (!f.active || f.state === LIFE.DEAD || f.player) continue
      const s = this.show[i]
      const d = Math.hypot(s.x - me.x, s.z - me.z)
      if (d > 24) continue
      if (f.state === LIFE.DOWNED) {
        const ally = f.team === 0
        if (f.reviver >= 0) L.bar(s.x, 1.15, s.z, 64, 9, f.reviveP, GREEN)
        else L.bar(s.x, 1.15, s.z, 58, 8, f.downT / LIVES.downTime, ORANGE)
        if (ally) L.icon('revive', s.x, 1.15, s.z, 34 + 4 * Math.sin(this.time * 7), 28)
      } else if (f.hurtT < 4 || f.state === LIFE.INJURED || (f.kind === 'hero' && d < 14)) {
        L.bar(s.x, s.y + 2.25, s.z, f.kind === 'hero' ? 74 : 52, f.kind === 'hero' ? 8 : 6, f.hp / f.maxHp, f.team === 0 ? GREEN : f.team < 0 ? RED : this.barColors[f.team])
      }
    }
    L.end(dt)
    if (sim.player.reviving >= 0) {
      this.reviveTick -= dt
      if (this.reviveTick <= 0) {
        this.reviveTick = 0.2
        const t = sim.fighters[sim.player.reviving]
        this.audio.play('reviveTick', { rate: 0.85 + t.reviveP * 0.8, vary: 0 })
        this.particles.sparkle(t.x, 0.5, t.z, 2, 0.4, 1, 0.6, 0.6)
      }
    }
  }

  // 0..1: how much fighting is going on around the player (drives the music).
  intensity() {
    const { sim } = this
    const p = sim.player
    let n = 0
    for (const f of sim.fighters) if (f.standing && f.team !== 0 && Math.abs(f.x - p.x) < 9 && Math.abs(f.z - p.z) < 9) n++
    return clamp(this.fight * 0.6 + n * 0.14, 0, 1)
  }
  frame = 0
}
const FULL_ANIM = COARSE_POINTER ? 20 : 32 // m within which characters animate every frame
let sim0 = { x: 0, z: 0 }
const UP = new Vector3(0, 1, 0)
const STILL = { grounded: true, vx: 0, vz: 0, vy: 0 }
const CAP = Array.from({ length: MACHINE.capacity + 1 }, (_, i) => `cap${i}`)
const GREEN = [0.25, 0.92, 0.42]
const RED = [0.95, 0.22, 0.2]
const ORANGE = [1, 0.68, 0.16]
