// Draws the simulation: character bodies, labels, bars, decals, and the reaction to events.
import { Color, Matrix4, Vector3 } from 'three'
import { BASE_LEVELS, BOUNTY, CLONE_TYPES, COARSE_POINTER, DAILY, GOLDEN, LIFE, LIVES, MUTATIONS, SHIELD, SIM, TEAMS, TRAINING, WEAPONS, WORLD } from '../config.js'
import { cloneName, guidePoint, levelOf, nearBoard, SLOTS, statsOf, trainingOf, usedCapacity } from '../sim/base.js'
import { questSize } from '../sim/daily.js'
import { goalText, isGolden } from '../sim/rewards.js'
import { BASES, worldX, worldZ } from '../sim/layout.js'
import { ACT } from '../sim/fighter.js'
import { angleDiff, clamp, damp } from '../core/math.js'
import { Animator } from './animator.js'
import { Avatars } from './avatars.js'
import { CH, CharacterRenderer, forwardKinematics, frames, headSize, PARTS, STRIDE } from './characters.js'
import { GEAR, STIRRER, swordOf, swordScale } from './gear.js'
import { Notes, Particles, SPRITE, Trails } from './effects.js'
import { Labels, SPEECH } from './labels.js'
import { Ragdolls } from './ragdolls.js'
import { Bubbles } from './bubbles.js'
import { Portraits } from './portraits.js'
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
    this.chars = new CharacterRenderer(scene)
    this.avatars = new Avatars(scene) // the player and the player's clones
    this.portraits = new Portraits(this.avatars) // pictures for the Team menu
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
    this.unitParts = new Float32Array(N)
    this.formAnim = new Animator()
    this.mutColors = Object.fromEntries(Object.entries(MUTATIONS).map(([k, m]) => [k, srgb(m.color)]))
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
    this.heroLabels = TEAMS.map((_, i) => (i ? L.item({ lines: HERO_LINES[i][0], px: 25, max: 30, priority: 3 }) : null))
    const own = (u, v) => ({ x: worldX(BASES[0], u, v), z: worldZ(BASES[0], u, v) })
    this.padLabel = L.item({ ...own(WORLD.pad.u, WORLD.pad.v), y: 1.55, lines: [['machine', 1], ['free', 0.92]], px: 30, max: 60, priority: 8 })
    this.brewPadLabel = L.item({ ...own(WORLD.cauldron.padU, WORLD.cauldron.padV), y: 1.55, lines: [['cauldron', 1], ['free', 0.92]], px: 30, max: 60, priority: 8 })
    this.goldenLabel = L.item({ lines: [['golden', 1], ['goldenPay', 0.95]], px: 27, max: 100, priority: 7, show: false })
    this.chestLabel = L.item({ ...own(WORLD.chest.u, WORLD.chest.v), y: 2, lines: [['chest', 1], ['chest0', 0.95]], px: 27, max: 40, priority: 7, show: false })
    this.brewLabel = L.item({ ...own(WORLD.cauldron.u, WORLD.cauldron.v), y: 3.6, lines: [['cauldron', 1]], px: 24, max: 26, priority: 4 })
    // Per machine: its clone type, progress or ARMY FULL, and the room it takes. The first one also
    // shows the capacity of the whole base.
    this.machineLabels = BASES.map((b, i) => Array.from({ length: SLOTS }, (_, s) => {
      const { u, v } = WORLD.machines[s]
      const lines = [['type-', 0.8], ['blank', 0.8], ['uses1', 0.62]]
      if (!s) lines.unshift(['capacity', 0.72], [CAP[BASE_LEVELS[0].capacity][0], 1.15])
      return L.item({ x: worldX(b, u, v), z: worldZ(b, u, v), y: 4.5, lines, px: i ? 19 : 24, max: i ? 17 : 32, priority: (i ? 1 : 5) - s * 0.1 })
    }))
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
        g.attributes.iG?.setX(0, 1)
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
        if (near && !a.stats.style) this.trails.start(a, a.mut ? this.mutColors[a.mut] : this.trailColors[a.weapon])
        else if (near) this.jab(a)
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
        if (a.shield && b?.player) hud.call('<span style="color:#8fe9ff">New player – protected</span>')
        break
      case 'shieldEnd':
        hud.call(SHIELD_END[e.text] ?? SHIELD_END.over, 2.6)
        P.ring(x, 1, z, 4, 0.45, 0.85, 1)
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
        if (e.v === 3 || e.v === 5) A.play('multi', { rate: 0.9 + e.v * 0.08, vary: 0 })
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
        if (e.v !== 0) break
        A.play('built')
        A.dip(0.35, 1)
        rig.shake(0.2)
        if (!e.flag) hud.announce('CLONE MACHINE BUILT!', 'gold', '', 1.6)
        break
      case 'evolve':
        this.evolved(e.v, near)
        break
      case 'brew':
        this.world.brewT[e.v] = 0
        if (near) {
          P.poof(x, 0.8, z, 14, 1, 0.6, 0.95)
          P.sparkle(x, 1.6, z, 24, 1, 0.45, 0.95, 1.6)
          P.ring(x, 0.1, z, 7, 1, 0.45, 0.95, 0.7)
        }
        if (e.v !== 0) break
        A.play('built')
        A.play('brew')
        rig.shake(0.12)
        hud.announce('MUTATION CAULDRON BUILT!', 'gold', '', 1.8)
        break
      case 'cloneOut':
        this.reset(a)
        if (a.mut) {
          const c = this.mutColors[a.mut]
          if (near) {
            P.ring(x, 0.1, z, 5.5, ...c, 0.6)
            P.sparkle(x, 1.3, z, 22, ...c, 1.5)
          }
          if (a.team === 0) {
            A.play('mutant', { boost: 3 })
            hud.announce(`${cloneName(a).toUpperCase()}!`, `mut-${a.mut}`, 'joined your army', 1.7, 'mut')
          }
        }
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
      case 'bonus':
        hud.announce(e.text === 'bounty' ? 'BOUNTY CLAIMED!' : 'GOLDEN BRAWLER DOWN!', 'gold', `<em>+$${e.v}</em>`, 2)
        this.notes.burst(x, y, z, e.v, true)
        A.play('fanfare')
        A.dip(0.3, 1.5)
        P.sparkle(x, 1.4, z, 26, 1, 0.8, 0.25, 1.8)
        break
      case 'quest':
        if (e.text === 'all') hud.announce('ALL DAILY QUESTS DONE!', 'gold', `<em>+$${e.v.toLocaleString('en-US')}</em>`, 2.4)
        else hud.announce('DAILY QUEST DONE!', 'gold', `${goalText({ kind: e.text, n: questSize(e.text) })} <em>+$${e.v.toLocaleString('en-US')}</em>`, 2.2)
        this.notes.burst(x, 2, z, e.v, true)
        A.play('fanfare')
        A.dip(0.3, 1.5)
        break
      case 'chest': {
        const cx = worldX(BASES[0], WORLD.chest.u, WORLD.chest.v)
        const cz = worldZ(BASES[0], WORLD.chest.u, WORLD.chest.v)
        hud.announce('DAILY CHEST!', 'gold', `<em>+$${e.v.toLocaleString('en-US')}</em>`, 2.2)
        this.notes.burst(cx, 1.3, cz, e.v, true)
        P.sparkle(cx, 1.4, cz, 34, 1, 0.8, 0.25, 1.8)
        P.ring(cx, 0.1, cz, 6, 1, 0.8, 0.25, 0.7)
        A.play('fanfare')
        A.dip(0.3, 1.5)
        rig.shake(0.1)
        break
      }
      case 'golden':
        this.reset(a) // it has just grown
        P.ring(x, 0.1, z, 8, 1, 0.8, 0.25, 0.8)
        P.sparkle(x, 1.6, z, 30, 1, 0.8, 0.25, 1.8)
        A.play('mutant', { boost: 3 })
        hud.announce('GOLDEN BRAWLER!', 'mut-golden', `<em>$${GOLDEN.reward}</em> for defeating it`, 2, 'golden')
        break
      case 'spree':
        if (a === me) {
          hud.announce(`${e.v} KILL SPREE!`, 'gold', 'without dying', 2, 'spree')
          A.play('fanfare')
          P.ring(x, 0.1, z, 7, 1, 0.8, 0.25, 0.7)
        } else hud.feedText(`${sim.nameOf(a)}: ${e.v} kill spree!`, a.team)
        break
      case 'crown':
        if (a === me) {
          hud.call(`<span style="color:#ffd23a">You wear the crown!</span> There is a $${BOUNTY.reward} bounty on you.`, 3)
          A.play('mutant', { boost: 2 })
          P.sparkle(x, 2.4, z, 20, 1, 0.8, 0.25, 1.4)
        } else hud.feedText(`${sim.nameOf(a)} wears the crown: $${BOUNTY.reward} bounty!`, a.team)
        break
      case 'train':
        if (e.v) break
        for (const f of sim.fighters) {
          if (!f.alive || f.kind !== 'clone' || f.team !== 0 || f.type !== e.text) continue
          P.ring(f.x, 0.1, f.z, 3.4, 1, 0.82, 0.3, 0.6)
          P.sparkle(f.x, 1.4, f.z, 12, 1, 0.82, 0.3, 1.4)
        }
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
    // Bodies are simulated at normal size and drawn in their own (see corpse()).
    const own = a.stats.w !== 1 || a.stats.h !== 1
    if (own) forwardKinematics(this.anim[a.id].pose, s.x, s.y, s.z, s.yaw, this.unitParts, 0)
    if (dist < 60) this.ragdolls.add(a, own ? this.unitParts : this.parts, own ? 0 : a.id * N, e.dx, e.dz, e.v, dist < 22)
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

  // Punches and thrusts have no blade to leave a trail: a short streak instead.
  jab(f) {
    const d = f.stats.reach * 1.9
    const s = Math.sin(f.yaw)
    const c = Math.cos(f.yaw)
    const y = f.y + 1.15 * f.stats.h
    for (let i = this.particles.count(3); i--; ) this.particles.spawn(SPRITE.STREAK, f.x + s * d * (0.35 + i * 0.2), y, f.z + c * d * (0.35 + i * 0.2), s * 9, 0, c * 9, 0.42, 0.12, 1, 0.96, 0.85, { add: 0.7, aim: true, alpha: 0.7 })
  }

  // New walls spring up around a base (world.js) in a cloud of dust.
  evolved(team, near) {
    const { particles: P, audio: A, hud, rig, sim } = this
    this.world.grow[team] = 0
    const b = BASES[team]
    if (!team || near) {
      const { halfW: W, halfD: D } = WORLD
      for (const [u0, v0, u1, v1] of [[-W, -D, W, -D], [-W, -D, -W, D], [W, -D, W, D], [-W, D, W, D]])
        for (let i = 0; i <= 5; i++) {
          const u = u0 + ((u1 - u0) * i) / 5
          const v = v0 + ((v1 - v0) * i) / 5
          P.dust(worldX(b, u, v), worldZ(b, u, v), 3, 1.8)
        }
    }
    const { name } = levelOf(sim.teams[team])
    if (team) return void hud.feedText(`${sim.teams[team].name}'s base is now a ${name}!`, team)
    const me = sim.player
    P.ring(me.x, 0.1, me.z, 12, 1, 0.82, 0.25, 0.8)
    for (let i = 0; i < 4; i++) P.sparkle(me.x + Math.sin(i * 1.57) * 2.4, 2, me.z + Math.cos(i * 1.57) * 2.4, 12, 1, 0.8, 0.25, 1.7)
    A.play('evolve')
    A.play('fanfare')
    A.dip(0.25, 1.8)
    rig.shake(0.3)
    hud.title(name.toUpperCase())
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
    forwardKinematics(this.anim[f.id].pose, s.x, s.y, s.z, s.yaw, this.parts, f.id * N, f.stats.w, f.stats.h)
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
      const kit = f.stats
      forwardKinematics(this.anim[i].pose, s.x, s.y, s.z, s.yaw, this.parts, i * N, kit.w, kit.h)
      const p = this.anim[i].pose
      const guard = f.protect > 0.05 && !f.shield ? 0.55 + 0.45 * Math.sin(this.time * 14) : 0
      const expr = f.state === LIFE.DOWNED ? 2 : s.flash > 0.05 || f.stun > 0 ? 2 : f.act === ACT.ATTACK || f.ai.target >= 0 ? 1 : f.state === LIFE.INJURED ? 2 : 0
      const flash = s.flash > 0.35 ? s.flash * 0.85 : 0
      const glow = f.reviver >= 0 ? 0.6 : 0
      if (kit.mut && d < 40) this.aura(kit.mut, s, dt)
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
        const geared = kit.type && kit.type !== 'clone' // arms hold gloves and weapons up, legs walk as ever
        const fight = act || geared ? 1 : this.anim[i].hurtT < 0.25 ? 0.6 : f.state === LIFE.INJURED ? 0.65 : 0
        const moving = Math.hypot(f.vx, f.vz) > 1
        av.pose(dt, f, s, this.parts, i * N, fight, (f.act === ACT.ATTACK && moving) || (geared && !act) ? 0 : 1)
        av.setShape(p[CH.SCALE], kit.w, kit.h)
        av.tint(flash, glow, guard, kit.mut)
        if (f.player && this.firstPerson) av.group.visible = false
        else if (GEAR[kit.type] || swordOf(kit.type) < 0) this.dress(av, kit, p[CH.SCALE], armed, p[CH.WX], p[CH.WZ], flash, glow, guard)
        else if (av.swordOut(dt, f.act === ACT.ATTACK || f.act === ACT.KICK || f.hurtT < 0.5) && armed) {
          av.hand(this.hand)
          this.chars.setFx(flash, 1, glow, guard)
          this.chars.addWeapon(this.hand, WEAPONS[f.weapon].mesh, p[CH.SCALE] * 0.92 * headSize(kit.w, kit.h), p[CH.WX], p[CH.WZ], kit.mut)
        }
        continue
      }
      this.chars.add(this.parts, i * N, f.look, f.team, armed ? this.swordMesh(f) : -1, p[CH.SCALE], flash, 1, glow, guard, expr, p[CH.WX], p[CH.WZ], kit, armed)
    }

    this.drawForming(dt)
    this.drawStirrers(dt)
    if (!paused) this.ragdolls.update(dt)
    for (const c of this.ragdolls.corpses) {
      if (!c.active) continue
      const t = this.corpse(c)
      const av = c.team === 0 ? this.avatars.take(c) : c.team > 0 ? this.remotes.get(c.team, false, c, c.out[0], c.out[2]) : null
      if (av) {
        av.limp(t, 0, c.kit.h)
        // Shrinks away instead of turning transparent: no extra shader to compile mid-fight.
        const k = Math.max(0.01, c.fade ?? 1)
        av.setShape(k, c.kit.w, c.kit.h)
        av.tint(c.t < 0.07 ? 0.8 : 0, 0, 0, c.kit.mut)
        if (GEAR[c.kit.type]) this.dress(av, c.kit, k, true, c.wx, 0, 0, 0, 0)
        continue
      }
      this.chars.add(t, 0, c.look, c.team, swordOf(c.kit.type) < 0 ? -1 : WEAPONS[c.weapon].mesh, 1, c.t < 0.07 ? 0.8 : 0, c.fade ?? 1, 0, 0, 3, c.wx, 0, c.kit, true)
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

  swordMesh(f) {
    return swordOf(f.type) < 0 ? -1 : WEAPONS[f.weapon].mesh
  }
  // A clone type's gear on an avatar.
  dress(av, kit, scale, armed, wx, wz, flash, glow, guard) {
    av.gearFrames(frames)
    this.chars.setFx(flash, 1, glow, guard)
    if (armed && swordOf(kit.type) >= 0) this.chars.addWeapon(frames.right, 0, scale * 0.92 * headSize(kit.w, kit.h) * swordScale(kit.type), wx, wz, kit.mut)
    this.chars.addGear(frames, kit, scale, armed, wx, wz)
  }
  // A mutated clone's own sparkle.
  aura(mut, s, dt) {
    if (Math.random() > dt * 4 * this.particles.scale) return
    const [r, g, b] = this.mutColors[mut]
    const x = s.x + (Math.random() - 0.5) * 0.9
    const z = s.z + (Math.random() - 0.5) * 0.9
    if (mut === 'shadow') this.particles.spawn(SPRITE.PUFF, x, s.y + 0.4, z, 0, 0.7, 0, 0.5, 0.8, 0.22, 0.07, 0.4, { grow: 0.4, alpha: 0.55 })
    else this.particles.spawn(mut === 'giant' ? SPRITE.GLOW : SPRITE.SPARK, x, s.y + 0.4 + Math.random() * 1.4, z, 0, mut === 'frost' ? -0.5 : 0.8, 0, 0.24, 0.8, r, g, b, { add: 0.7, spin: 3 })
  }
  // A body's parts in its own size: the ragdoll's, scaled about the ground beneath it.
  corpse(c) {
    const k = c.kit.h
    if (k === 1) return c.out
    const t = this.unitParts
    t.set(c.out)
    for (let p = 0; p < N; p += STRIDE) {
      t[p] = c.out[0] + (c.out[p] - c.out[0]) * k
      t[p + 1] = c.out[p + 1] * k
      t[p + 2] = c.out[2] + (c.out[p + 2] - c.out[2]) * k
    }
    return t
  }

  // The clones taking shape inside the machines.
  drawForming(dt) {
    const { sim } = this
    for (let i = 0; i < BASES.length; i++) for (let k = 0; k < SLOTS; k++) {
      const m = sim.machines[i][k]
      if (!m.built || !m.type || m.progress <= 0.02) continue
      const b = BASES[i]
      const x = worldX(b, WORLD.machines[k].u, WORLD.machines[k].v)
      const z = worldZ(b, WORLD.machines[k].u, WORLD.machines[k].v)
      if (Math.hypot(x - this.camera.position.x, z - this.camera.position.z) > 55) continue
      const kit = statsOf('clone', m.type)
      const p = this.formAnim.pose
      p.fill(0)
      const t = m.progress
      p[CH.SCALE] = (0.55 + 0.45 * Math.min(1, t * 1.3)) * 0.92
      p[CH.SLZ] = 0.2
      p[CH.SRZ] = -0.2
      p[CH.HX] = 0.25 * (1 - t)
      p[CH.WX] = -2.9
      const y = 0.5 + 0.12 * Math.sin(this.time * 2.2 + i + k)
      const yaw = b.yaw + Math.sin(this.time * 0.9 + k) * 0.4
      forwardKinematics(p, x, y, z, yaw, this.formParts, 0, kit.w, kit.h)
      const spark = Math.random() < dt * 5
      if (spark) this.particles.spawn(SPRITE.GLOW, x + (Math.random() - 0.5) * 1.6, 0.6, z + (Math.random() - 0.5) * 1.6, 0, 1.4, 0, 0.28, 1.3, 0.35, 1, 0.55, { add: 1 })
      const armed = m.type !== 'spearman' // too long for the tube
      const av = i === 0 ? this.avatars.take(m) : null
      if (av) {
        const glow = 1.5 * (1 - t) + 0.12
        this.stand(av, dt, x, y, z, yaw, p[CH.SCALE], kit)
        av.tint(0, glow)
        if (GEAR[kit.type]) this.dress(av, kit, p[CH.SCALE], armed && swordOf(m.type) < 0, p[CH.WX], 0, 0, glow, 0)
        continue
      }
      this.chars.add(this.formParts, 0, TEAMS[i].look, i, -1, p[CH.SCALE], 0, clamp(0.12 + t * 1.05, 0, 1), 1.1 * (1 - t) + 0.12, 0, 0, p[CH.WX], 0, kit, armed)
    }
  }
  // An avatar that is only on show.
  stand(av, dt, x, y, z, yaw, scale, kit) {
    av.locomote(dt, STILL)
    av.weight = 0
    av.group.visible = true
    av.group.position.set(x, y, z)
    av.group.quaternion.setFromAxisAngle(UP, yaw)
    av.setShape(scale, kit.w, kit.h)
  }

  // Every cauldron near the camera: a clone stirring it, bubbles and steam.
  drawStirrers(dt) {
    const { sim } = this
    const { u, v, stirrer } = WORLD.cauldron
    for (const b of BASES) {
      const i = b.index
      if (!sim.teams[i].cauldron) continue
      const x = worldX(b, u, v + stirrer)
      const z = worldZ(b, u, v + stirrer)
      const d = Math.hypot(x - this.camera.position.x, z - this.camera.position.z)
      if (d > 42) continue
      const px = worldX(b, u, v)
      const pz = worldZ(b, u, v)
      if (Math.random() < dt * 9 * this.particles.scale) {
        const a = Math.random() * 6.28
        const r = Math.random() * 0.75
        this.particles.spawn(Math.random() < 0.6 ? SPRITE.RING : SPRITE.GLOW, px + Math.cos(a) * r, 1.42, pz + Math.sin(a) * r, 0, 0.5 + Math.random() * 0.6, 0, 0.16 + Math.random() * 0.16, 0.7, 1, 0.62, 0.95, { grow: 0.25, add: 0.4 })
      }
      const turn = this.time * 2.6
      const p = this.formAnim.pose
      p.fill(0)
      p[CH.SCALE] = 0.86
      p[CH.TX] = 0.22 + 0.06 * Math.sin(turn)
      p[CH.TY] = 0.22 * Math.cos(turn)
      p[CH.HX] = 0.2
      p[CH.SRX] = -1.12 + 0.16 * Math.sin(turn)
      p[CH.SRY] = 0.25 * Math.cos(turn)
      p[CH.SLX] = -1.0 + 0.16 * Math.sin(turn)
      p[CH.SLY] = -0.35
      p[CH.ER] = p[CH.EL] = -0.45
      p[CH.WX] = 0.75
      const yaw = Math.atan2(px - x, pz - z)
      forwardKinematics(p, x, 0.4, z, yaw, this.formParts, 0)
      const av = i === 0 ? this.avatars.take('stirrer') : null
      if (av) {
        av.pose(dt, HELPING, { x, y: 0.4, z, yaw }, this.formParts, 0, 1, 1)
        av.setShape(p[CH.SCALE])
        av.tint(0)
        this.dress(av, HELPER, p[CH.SCALE], true, p[CH.WX], 0, 0, 0, 0)
      } else this.chars.add(this.formParts, 0, TEAMS[i].look, i, -1, p[CH.SCALE], 0, 1, 0, 0, 0, p[CH.WX], 0, HELPER, true)
    }
  }

  // The glow of the TEAM pads and the torches of a Fortress.
  basePads() {
    const { sim } = this
    const q = this.particles.quads
    const cam = this.camera.position
    for (const b of BASES) {
      const i = b.index
      if (Math.hypot(b.cx - cam.x, b.cz - cam.z) > 60) continue
      if (i === 0) for (let k = 0; k < SLOTS; k++) {
        if (!sim.machines[0][k].built) continue
        const x = worldX(b, WORLD.machines[k].u, WORLD.machines[k].v + WORLD.teamPad.dv)
        const z = worldZ(b, WORLD.machines[k].u, WORLD.machines[k].v + WORLD.teamPad.dv)
        q.add(x, 0.04, z, 4, 4, SPRITE.GLOW, 0.2, 1, 0.4, 0.3 + 0.08 * Math.sin(this.time * 3 + k), 0, 1, 0.8)
      }
      for (const [x, y, z] of this.world.torches[i]) {
        const f = 0.85 + 0.15 * Math.sin(this.time * 17 + x * 3) + 0.08 * Math.sin(this.time * 31 + z)
        q.add(x, y + 0.06, z, 0.5 * f, 0.72 * f, SPRITE.GLOW, 1, 0.55, 0.12, 1, 0, 0, 0.6)
        q.add(x, y, z, 1.5 * f, 1.5 * f, SPRITE.GLOW, 1, 0.45, 0.1, 0.35, 0, 0, 1)
      }
    }
  }
  // The own chest while today's reward waits in it.
  chestGlow() {
    const d = this.sim.director.daily
    this.chestLabel.show = !!d?.ready
    if (!d?.ready) return
    this.chestLabel.lines[1][0] = CHEST_PAY[d.chest]
    const { x, z } = this.chestLabel
    const q = this.particles.quads
    const a = 0.5 + 0.5 * Math.sin(this.time * 3)
    q.add(x, 0.045, z, 6, 6, SPRITE.GLOW, 1, 0.78, 0.15, 0.8 + 0.2 * a, 0, 1, 0.15)
    for (let i = 0; i < 3; i++) {
      const k = (this.time * 0.5 + i / 3) % 1
      q.add(x, 0.05, z, 2.4 + k * 3.2, 2.4 + k * 3.2, SPRITE.RING, 1, 0.8, 0.2, 1 - k, 0, 1, 0.4)
    }
    q.add(x, 1, z, 4 + 0.4 * a, 4 + 0.4 * a, SPRITE.GLOW, 1, 0.72, 0.15, 0.55 + 0.2 * a, 0, 0, 0.6)
    if (Math.random() < 0.25) this.particles.spawn(SPRITE.SPARK, x + (Math.random() - 0.5) * 1.8, 1, z + (Math.random() - 0.5) * 1.4, 0, 1.3, 0, 0.24, 0.9, 1, 0.82, 0.3, { add: 0.8, spin: 3 })
  }
  // The pad the player should step on now, or null.
  get pad() {
    const { stage } = this.sim.director
    return stage === 'pad' || stage === 'cauldron' ? this.guide(stage) : null
  }
  // Where the guide arrows lead: [x, z] or null.
  guide(stage = this.sim.director.stage) {
    const p = guidePoint(stage)
    return p && [worldX(BASES[0], ...p), worldZ(BASES[0], ...p)]
  }
  get readsBoard() {
    return nearBoard(this.sim.player, 20)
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
      q.add(s.x, 0.034, s.z, (down ? 2 : 1.35) * k * f.stats.w, (down ? 1.7 : 1.35) * k * f.stats.w, SPRITE.BLOB, 0, 0.05, 0.02, (this.shadows ? 0.26 : 0.5) * k, 0, 1, 0)
      if (f.player) q.add(s.x, 0.045, s.z, 1.75, 1.75, SPRITE.RING, 1, 0.88, 0.2, 0.75, 0, 1, 0.4)
      else if (f.mut && !down) q.add(s.x, 0.045, s.z, 1.7 * f.stats.w, 1.7 * f.stats.w, SPRITE.RING, ...this.mutColors[f.mut], 0.7, 0, 1, 0.5)
      else if (f.team === 0 && !down) q.add(s.x, 0.045, s.z, 1.45 * f.stats.w, 1.45 * f.stats.w, SPRITE.RING, 0.35, 1, 0.5, 0.42, 0, 1, 0.3)
      if (f.shield && !(f.player && this.firstPerson)) this.shieldBubble(s, f.shield === SHIELD.GRACE)
      if (f.reviver >= 0) {
        const a = (this.time * 1.4) % 1
        q.add(s.x, 0.05, s.z, 1 + a * 2.2, 1 + a * 2.2, SPRITE.RING, 0.35, 1, 0.5, 1 - a, 0, 1, 0.6)
      }
    }
    for (const c of this.ragdolls.corpses) if (c.active && !this.shadows) q.add(c.out[0], 0.034, c.out[2], 1.5, 1.5, SPRITE.BLOB, 0, 0.05, 0.02, 0.3 * (c.fade ?? 1), 0, 1, 0)
    this.basePads()
    this.chestGlow()
    if (this.pad) {
      const [x, z] = this.pad
      for (let i = 0; i < 3; i++) {
        const a = (this.time * 0.55 + i / 3) % 1
        const d = 2.6 + a * 3
        q.add(x, 0.05, z, d, d, SPRITE.RING, 0.3, 1, 0.4, (1 - a) * 0.9, 0, 1, 0.6)
      }
      if (Math.random() < 0.2) this.particles.spawn(SPRITE.SPARK, x + (Math.random() - 0.5) * 2, 0.3, z + (Math.random() - 0.5) * 2, 0, 1.6, 0, 0.2, 0.9, 0.5, 1, 0.6, { add: 0.8, spin: 3 })
    }
  }

  // The Newcomer Shield: a soft bubble that flickers while it is running out.
  shieldBubble(s, ending) {
    const q = this.particles.quads
    const a = ending ? 0.55 + 0.45 * Math.sin(this.time * 9) : 0.9 + 0.1 * Math.sin(this.time * 2.5)
    const d = 3.1 + 0.07 * Math.sin(this.time * 2.5)
    q.add(s.x, s.y + 1.2, s.z, d, d, SPRITE.RING, 0.45, 0.88, 1, 0.8 * a, 0, 0, 0.5)
    q.add(s.x, s.y + 1.2, s.z, d * 1.1, d * 1.1, SPRITE.GLOW, 0.3, 0.75, 1, 0.22 * a, 0, 0, 0.8)
    q.add(s.x, 0.05, s.z, 2.9, 2.9, SPRITE.RING, 0.45, 0.88, 1, 0.6 * a, 0, 1, 0.5)
  }

  // Everything drawn as text or bars; runs after the camera has moved.
  overlay(dt, w, h) {
    const { sim, labels: L } = this
    const me = this.show[sim.player.id]
    L.zones = this.hud.zones
    L.begin(this.camera, w, h)
    this.padLabel.show = sim.director.stage === 'pad'
    this.brewPadLabel.show = sim.director.stage === 'cauldron'
    this.brewLabel.show = sim.teams[0].cauldron
    for (let i = 0; i < BASES.length; i++) {
      const t = sim.teams[i]
      const used = usedCapacity(sim, i)
      for (let k = 0; k < SLOTS; k++) {
        const m = sim.machines[i][k]
        const it = this.machineLabels[i][k]
        it.show = m.built
        if (!m.built) continue
        const need = CLONE_TYPES[m.type]?.capacity ?? 0
        const o = k ? 0 : 2
        if (!k) it.lines[1][0] = CAP[t.capacity][used]
        const working = m.progress > 0
        it.lines[o][0] = TYPE_LABEL[m.type]
        it.lines[o + 1][0] = working ? 'blank' : !need ? 'pick' : used + need > t.capacity ? (used >= t.capacity ? 'full' : 'room') : 'blank'
        it.lines[o + 2][0] = USES[need]
        if (working && it.alpha > 0.3 && it.u) {
          const px = it.u / (L.k * L.depth(it.x, it.y, it.z) * L.ui)
          L.bar(it.x, it.y, it.z, 4.6 * px, 0.5 * px, m.progress, GREEN, it.alpha, 0.98 * px)
        }
      }
    }
    for (let i = 1; i < TEAMS.length; i++) {
      const f = sim.fighters[sim.teams[i].hero]
      const s = this.show[f.id]
      const it = this.heroLabels[i]
      it.show = f.alive
      it.lines = HERO_LINES[i][f.shield ? 1 : 0]
      it.x = s.x
      it.z = s.z
      it.y = s.y + (f.state === LIFE.DOWNED ? 1.35 : 2.55)
    }
    const slim = L.slim
    this.goldenLabel.show = false
    for (const f of sim.fighters) {
      if (!f.alive || !isGolden(f)) continue
      const s = this.show[f.id]
      Object.assign(this.goldenLabel, { show: true, x: s.x, y: s.y + 3.35, z: s.z })
    }
    const king = sim.crown >= 0 ? sim.fighters[sim.teams[sim.crown].hero] : null
    if (king?.alive && !(king.player && this.firstPerson)) {
      const s = this.show[king.id]
      L.icon('crown', s.x, s.y + (king.state === LIFE.DOWNED ? 1.35 : 2.55), s.z, 38 * slim, king.player ? 16 : 46 * slim)
    }
    for (let i = 0; i < MAXF; i++) {
      const f = sim.fighters[i]
      if (!f.active || f.state === LIFE.DEAD || f.player) continue
      const s = this.show[i]
      const d = Math.hypot(s.x - me.x, s.z - me.z)
      if (d > 24) continue
      const top = s.y + 2.25 * Math.max(1, f.stats.h) + (f.stats.h > 1.1 ? 0.15 : 0)
      const stars = f.kind === 'clone' && f.state !== LIFE.DOWNED ? TRAINING.stars.filter((l) => trainingOf(sim.teams[f.team], f.type) >= l).length : 0
      if (stars) L.icon(STARS[stars], s.x, top + (f.mut ? 0.95 : 0.4), s.z, 21 * slim, 0, clamp((24 - d) / 4, 0, 1))
      if (f.mut && f.kind === 'clone' && f.state !== LIFE.DOWNED) L.mutant(f, s.x, top + 0.42, s.z, clamp((24 - d) / 4, 0, 1))
      if (f.state === LIFE.DOWNED) {
        const ally = f.team === 0
        if (f.reviver >= 0) L.bar(s.x, 1.15, s.z, 64 * slim, 9 * slim, f.reviveP, GREEN)
        else L.bar(s.x, 1.15, s.z, 58 * slim, 8 * slim, f.downT / LIVES.downTime, ORANGE)
        if (ally) L.icon('revive', s.x, 1.15, s.z, 34 + 4 * Math.sin(this.time * 7), 28)
      } else if (f.hurtT < 4 || f.state === LIFE.INJURED || (f.kind === 'hero' && d < 14)) {
        L.bar(s.x, top, s.z, (f.kind === 'hero' ? 74 : 52) * slim, (f.kind === 'hero' ? 8 : 6) * slim, f.hp / f.maxHp, f.team === 0 ? GREEN : f.team < 0 ? RED : this.barColors[f.team])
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
const HERO_LINES = TEAMS.map((_, i) => [[[`hero${i}`, 1]], [['shielded', 0.85], [`hero${i}`, 1]]])
const SHIELD_END = {
  left: 'You left your base: <i>shield off!</i>',
  attack: 'You attacked: <i>shield off!</i>',
  over: 'Shield off. <span style="color:#6dff74">Time to fight!</span>',
}
const FULL_ANIM = COARSE_POINTER ? 20 : 32 // m within which characters animate every frame
let sim0 = { x: 0, z: 0 }
const UP = new Vector3(0, 1, 0)
const HELPING = { grounded: true, vx: 0, vz: 0, vy: 0, stats: statsOf('clone', 'clone') }
const STILL = { grounded: true, vx: 0, vz: 0, vy: 0 }
const CAP = Object.fromEntries(BASE_LEVELS.map(({ capacity: c }) => [c, Array.from({ length: c + 1 }, (_, i) => `cap${i}/${c}`)]))
const TYPE_LABEL = Object.fromEntries(['', ...Object.keys(CLONE_TYPES)].map((k) => [k, `type-${k}`]))
const CHEST_PAY = DAILY.chest.map((_, i) => `chest${i}`)
const STARS = ['', 'star1', 'star2']
const USES = ['uses0', 'uses1', 'uses2', 'uses3']
const HELPER = { ...statsOf('clone', 'clone'), type: STIRRER }
const GREEN = [0.25, 0.92, 0.42]
const RED = [0.95, 0.22, 0.2]
const ORANGE = [1, 0.68, 0.16]
