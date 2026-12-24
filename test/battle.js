// A scripted player and long battles, shared by the tests. node --test runs files side by side.
import assert from 'node:assert/strict'
import { SIM, WORLD } from '../src/config.js'
import { assignClone, botBase, buyClone, evolve, guidePoint, isGuide, nearBoard, teamPadAt, usedCapacity } from '../src/sim/base.js'
import { BASES, worldX, worldZ } from '../src/sim/layout.js'
import { nextWaypoint, reachable } from '../src/sim/nav.js'
import { Sim, regionOf } from '../src/sim/sim.js'

export const DONE = { tutorialDone: true, cash: 0, kills: 0, goal: 0, goalKills: 0, weapon: 'longsword' }
const MAXED = { baseLevel: 3, clones: ['clone', 'boxer', 'tall', 'sumo', 'spearman', 'dwarf', 'medic'], machines: ['sumo', 'medic', 'dwarf'], cauldron: true }

// Walks at the nearest target and swings.
export function drive(s) {
  const p = s.player
  const it = p.intent
  const { stage } = s.director
  const [u, v] = guidePoint(stage === 'boxer' ? 'machine' : stage) ?? [WORLD.pad.u, WORLD.pad.v]
  let tx = worldX(BASES[0], u, v)
  let tz = worldZ(BASES[0], u, v)
  if (stage === 'boxer') buyClone(s, 0, 'boxer')
  if (stage === 'evolve' && nearBoard(p)) evolve(s, 0)
  if (stage === 'second' && teamPadAt(s, p) === 1) assignClone(s, 0, 1, 'boxer')
  if (!['pad', 'build', 'clone'].includes(stage) && !isGuide(stage)) {
    if (!s.gates[0].want) s.useGate(p, true) || ((tx = worldX(BASES[0], 0, 11)), (tz = worldZ(BASES[0], 0, 11)))
    let bd = 1e9
    let best = null
    for (const f of s.fighters) {
      if (!s.canHurt(p, f) || !reachable(p.x, p.z, f.x, f.z, s.gates)) continue
      if (s.director.stage === 'fight' && !f.tutorial) continue
      const d = Math.hypot(f.x - p.x, f.z - p.z)
      if (d < bd) (bd = d), (best = f)
    }
    if (best) {
      tx = best.x
      tz = best.z
      if (bd < 2.3 && s.tick % 8 === 0) it.attack = true
      if (bd < 1.4) tx = p.x, tz = p.z
    }
  }
  const w = {}
  nextWaypoint(p.x, p.z, tx, tz, s.gates, w, s.blocks)
  const d = Math.hypot(w.x - p.x, w.z - p.z)
  it.mx = d > 0.2 ? (w.x - p.x) / d : 0
  it.mz = d > 0.2 ? (w.z - p.z) / d : 0
}

// Ten simulated minutes per seed. `top`: every base at the last level, so the biggest armies.
export function battles(seeds, top) {
  for (const seed of seeds) {
    const s = new Sim({ seed, save: top ? { ...DONE, ...MAXED } : DONE })
    if (top) for (let i = 1; i < 5; i++) botBase(s, i, 9)
    const region = new Map()
    const closed = [0, 0, 0, 0, 0]
    const idle = new Map()
    let peak = 0
    let sum = 0
    let longest = 0
    let frozen = 0
    for (let i = 0; i < 60 * 600; i++) {
      drive(s)
      const solidBefore = s.gates.map((g) => g.solid && g.latched)
      s.step(SIM.step)
      let respawned = new Set()
      for (let e = 0; e < s.eventCount; e++) if (s.events[e].type === 'respawn') respawned.add(s.events[e].a.uid)
      s.eventCount = 0
      const n = s.aliveCount()
      peak = Math.max(peak, n)
      sum += n
      for (let t = 0; t < 5; t++) {
        assert.ok(usedCapacity(s, t) <= s.teams[t].capacity)
        closed[t] = t && s.gates[t].solid ? closed[t] + SIM.step : 0
        longest = Math.max(longest, closed[t])
      }
      for (const f of s.fighters) {
        if (!f.alive) continue
        assert.ok(Number.isFinite(f.x + f.z + f.y + f.yaw))
        assert.ok(Math.hypot(f.x, f.z) <= WORLD.radius + 1e-6)
        const r = regionOf(f.x, f.z)
        const was = region.get(f.uid)
        if (was !== undefined && was !== r) assert.ok(!solidBefore[was >= 0 ? was : r] || !s.gates[was >= 0 ? was : r].solid, 'crossed a closed gate')
        region.set(f.uid, r)
        if (f.state >= 2) idle.delete(f.uid) // lying down is not being stuck
        // Wants to move, but has not left a 0.5 m spot for 6 s: stuck.
        if (i % 60 === 0 && f.state < 2) {
          const q = idle.get(f.uid)
          if (!q || Math.hypot(q.x - f.x, q.z - f.z) > 0.5 || !f.ai.moving || f.player) idle.set(f.uid, { x: f.x, z: f.z, t: s.time })
          else if (s.time - q.t > 6) frozen++, idle.set(f.uid, { x: f.x, z: f.z, t: s.time }), console.log('   frozen', f.kind, f.team, f.ai.mode, f.x.toFixed(1), f.z.toFixed(1), r, f.ai.target)
        }
      }
    }
    console.log(`   seed ${seed}: peak ${peak} chars, average ${(sum / 36000).toFixed(1)}, my kills ${s.teams[0].kills}, rivals ${s.teams.slice(1).map((t) => t.kills)}, sidesteps ${s.stats.stuck}, frozen ${frozen}, longest closed ${longest.toFixed(1)} s`)
    assert.equal(frozen, 0)
    assert.ok(longest < 14)
    assert.equal(s.stats.dropped, 0)
  }
}
