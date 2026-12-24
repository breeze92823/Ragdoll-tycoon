// Rule tests for the simulation. Run: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { LIFE, LIVES, MACHINE, SIM, WORLD } from '../src/config.js'
import { Sim, regionOf } from '../src/sim/sim.js'
import { BASES, localV, worldX, worldZ } from '../src/sim/layout.js'

const DONE = { tutorialDone: true, cash: 0, kills: 0, goal: 0, goalKills: 0, weapon: 'longsword' }
const run = (s, secs, each) => {
  for (let i = 0; i < secs / SIM.step; i++) {
    s.step(SIM.step)
    each?.(s)
    s.eventCount = 0
  }
}
const quiet = (seed = 1) => {
  // Only the player's team: no rivals, no Brawlers.
  const s = new Sim({ seed, save: DONE })
  s.ai.populate = () => {}
  for (let i = 1; i < 5; i++) {
    s.machines[i].hold = true
    s.fighters[s.teams[i].hero].state = LIFE.DEAD
    s.fighters[s.teams[i].hero].respawnT = 1e9
  }
  return s
}
const at = (f, team, u, v) => {
  f.x = f.px = worldX(BASES[team], u, v)
  f.z = f.pz = worldZ(BASES[team], u, v)
  f.vx = f.vz = f.kx = f.kz = 0
}
const mine = (s) => s.fighters.filter((f) => f.active && f.kind === 'clone' && f.team === 0)
const openGate = (s, on) => {
  const g = s.gates[0]
  g.want = on
  g.p = on ? 1 : 0
  g.solid = g.latched = !on
}

test('prompts can be asked for before the first step', () => {
  assert.equal(new Sim({ seed: 1 }).playerPrompt({}).type, '')
})

test('capacity counts downed clones; production resumes only after a full death', () => {
  const s = quiet()
  run(s, 40)
  assert.equal(s.cloneCount(0), MACHINE.capacity)
  const c = mine(s)[0]
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  c.hp = 0
  s.down(c, foe)
  s.fighters.forEach((f) => (f.intent.reviveId = -1))
  s.ai.reviveJob = () => false
  run(s, LIVES.downTime - 0.5, () => assert.ok(s.cloneCount(0) <= 3))
  assert.equal(c.state, LIFE.DOWNED)
  assert.equal(s.machines[0].progress, 0)
  run(s, 1)
  assert.equal(s.cloneCount(0), 2)
  assert.ok(s.machines[0].progress > 0)
  run(s, 9)
  assert.equal(s.cloneCount(0), 3)
})

test('a closed gate stops walking, sprinting and knockback in both directions, for everyone', () => {
  for (const [v, dir] of [[WORLD.halfD - 2, 1], [WORLD.halfD + 2, -1]]) {
    const s = quiet()
    run(s, 20)
    openGate(s, false)
    const b = BASES[0]
    const foe = s.spawn('brawler', -1, 0, 0, 0)
    const all = [s.player, ...mine(s), foe]
    s.ai.update = () => {}
    all.forEach((f, i) => at(f, 0, (i - 2) * 0.9, v))
    run(s, 4, () => {
      for (const f of all) {
        f.intent.mx = b.fx * dir
        f.intent.mz = b.fz * dir
        f.intent.sprint = true
        if (s.tick % 40 === 0) (f.kx = b.fx * dir * 40), (f.kz = b.fz * dir * 40)
        assert.equal(Math.sign(localV(b, f.x, f.z) - WORLD.halfD), -dir)
      }
    })
  }
})

test('nobody can hit, kick or revive through a closed gate or a fence', () => {
  const s = quiet()
  openGate(s, false)
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  s.ai.update = () => {}
  const tryHit = () => {
    foe.hp = foe.maxHp
    s.player.yaw = BASES[0].yaw
    for (let i = 0; i < 3; i++) {
      s.player.intent.attack = true
      run(s, 0.45)
    }
    return foe.hp < foe.maxHp
  }
  at(s.player, 0, 0, WORLD.halfD - 0.8)
  at(foe, 0, 0, WORLD.halfD + 0.8)
  assert.equal(tryHit(), false)
  openGate(s, true)
  at(s.player, 0, 0, WORLD.halfD - 0.8)
  at(foe, 0, 0, WORLD.halfD + 0.8)
  assert.equal(tryHit(), true)
  at(s.player, 0, 7, WORLD.halfD - 0.8)
  at(foe, 0, 7, WORLD.halfD + 0.8)
  assert.equal(tryHit(), false)
})

test('clones wait inside a closed gate without pushing it, then rejoin when it opens', () => {
  const s = quiet()
  run(s, 30)
  openGate(s, false)
  at(s.player, 0, 0, WORLD.halfD + 10)
  run(s, 6)
  const cs = mine(s)
  const before = cs.map((c) => [c.x, c.z])
  run(s, 3)
  cs.forEach((c, i) => {
    assert.equal(regionOf(c.x, c.z), 0)
    assert.ok(Math.hypot(c.x - before[i][0], c.z - before[i][1]) < 0.3, 'clone stands calmly')
    assert.ok(localV(BASES[0], c.x, c.z) < WORLD.halfD - 1.2, 'not pressed against the gate')
  })
  s.setGate(0, true)
  run(s, 5)
  cs.forEach((c) => assert.ok(Math.hypot(c.x - s.player.x, c.z - s.player.z) < 7, 'rejoined'))
})

test('clones shut outside wait near the gate', () => {
  const s = quiet()
  run(s, 30)
  openGate(s, true)
  mine(s).forEach((c, i) => at(c, 0, i * 2 - 2, WORLD.halfD + 12))
  openGate(s, false)
  at(s.player, 0, 0, 0)
  run(s, 7)
  mine(s).forEach((c) => {
    const v = localV(BASES[0], c.x, c.z)
    assert.ok(v > WORLD.halfD + 1.5 && v < WORLD.halfD + 8)
  })
})

test('closing on someone in the doorway pushes them clear before it latches', () => {
  for (const v of [-0.3, 0.02, 0.3]) {
    const s = quiet()
    openGate(s, true)
    s.machines[0].hold = true
    at(s.player, 0, 0.5, WORLD.halfD + v)
    assert.ok(s.useGate(s.player, false))
    run(s, 2.5)
    assert.ok(s.gates[0].latched)
    assert.ok(Math.abs(localV(BASES[0], s.player.x, s.player.z) - WORLD.halfD) >= 0.55)
  }
})

test('only the owner can use a gate, and only nearby', () => {
  const s = quiet()
  run(s, 12)
  at(s.player, 1, 0, WORLD.halfD - 1)
  assert.equal(s.canUseGate(s.player), false)
  at(s.player, 0, 0, 0)
  assert.equal(s.canUseGate(s.player), false)
  at(s.player, 0, 0, WORLD.halfD - 2)
  assert.equal(s.canUseGate(s.player), true)
  at(s.player, 0, 0, WORLD.halfD + 2)
  assert.equal(s.canUseGate(s.player), true)
  assert.equal(s.canUseGate(mine(s)[0]), false)
})

test('revive takes about 2 s, gives 40% health, and damage interrupts it', () => {
  const s = quiet()
  run(s, 12)
  s.ai.update = () => {}
  const c = mine(s)[0]
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  at(c, 0, 5, 0)
  at(s.player, 0, 5, 1.2)
  c.hp = 0
  s.down(c, foe)
  s.player.intent.reviveId = c.id
  run(s, 1.2)
  assert.ok(c.reviveP > 0.4)
  s.damage(foe, s.player, 5, 0, 0, 0, false)
  assert.equal(s.player.reviving, -1)
  assert.equal(c.reviveP, 0)
  run(s, 2.8)
  assert.equal(c.state, LIFE.HEALTHY)
  assert.ok(Math.abs(c.hp / c.maxHp - 0.4) < 0.05)
  assert.ok(c.protect > 0)
})

test('fully dead is final: no prompt, no revive, one reward', () => {
  const s = quiet()
  run(s, 12)
  s.ai.update = () => {}
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  at(foe, 0, 5, 0)
  at(s.player, 0, 5, 1.2)
  s.down(foe, s.player)
  assert.equal(s.teams[0].cash, 0, 'downing pays nothing')
  s.kill(foe, s.player, 0, 1, 5, true)
  const cash = s.teams[0].cash
  assert.ok(cash >= 60)
  s.kill(foe, s.player, 0, 1, 5, true)
  assert.equal(s.teams[0].cash, cash)
  assert.equal(s.teams[0].kills, 1)
  const c = mine(s)[0]
  at(c, 0, 5, 0)
  s.kill(c, null, 0, 0, 0, false)
  assert.equal(s.canRevive(s.player, c), false)
  assert.equal(s.playerPrompt({}).type, '')
})

test('a sword finishes a downed enemy for bonus cash; downing and reviving never pays', () => {
  const s = quiet()
  s.machines[0].hold = true
  s.ai.update = () => {}
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  const pal = s.spawn('brawler', -1, 0, 0, 0)
  at(s.player, 0, 5, 1.4)
  at(foe, 0, 5, 0)
  at(pal, 0, 6, -0.6)
  for (let i = 0; i < 3; i++) {
    s.down(foe, s.player)
    pal.intent.reviveId = foe.id
    run(s, 2.3)
    assert.equal(foe.state, LIFE.HEALTHY)
  }
  assert.equal(s.teams[0].cash, 0)
  pal.active = false
  run(s, 2) // the protection after a revive has to run out
  s.down(foe, s.player)
  run(s, 0.6)
  s.player.yaw = BASES[0].yaw + Math.PI
  s.player.intent.attack = true
  run(s, 0.5)
  assert.equal(foe.active, false)
  assert.equal(s.teams[0].cash, 80)
  assert.equal(s.teams[0].kills, 1)
})

test('my clones revive me; if nobody can, I respawn at my base with protection', () => {
  const s = quiet()
  run(s, 20)
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  openGate(s, true)
  at(s.player, 0, 0, 0)
  run(s, 2)
  foe.active = false
  s.down(s.player, foe)
  run(s, 6)
  assert.equal(s.player.state, LIFE.HEALTHY)
  mine(s).forEach((c) => (c.active = false))
  s.machines[0].hold = true
  s.down(s.player, foe)
  run(s, LIVES.downTime + 0.2)
  assert.equal(s.player.state, LIFE.DEAD)
  run(s, LIVES.respawnTime + 0.1)
  assert.equal(s.player.state, LIFE.HEALTHY)
  assert.equal(s.player.hp, s.player.maxHp)
  assert.ok(s.player.protect > 2)
  assert.equal(regionOf(s.player.x, s.player.z), 0)
})

test('life states only move forward, except through a revive', () => {
  const s = new Sim({ seed: 5, save: DONE })
  const last = new Map()
  let revived = 0
  for (let i = 0; i < 240 * 60; i++) {
    const saved = new Set()
    s.step(SIM.step)
    for (let e = 0; e < s.eventCount; e++) if (s.events[e].type === 'revived') saved.add(s.events[e].a.uid), revived++
    s.eventCount = 0
    for (const f of s.fighters) {
      if (!f.active) continue
      const was = last.get(f.uid) ?? 0
      if (f.state < was) assert.ok(was === LIFE.DOWNED && f.state === LIFE.HEALTHY && saved.has(f.uid), `illegal ${was}->${f.state}`)
      last.set(f.uid, f.state)
    }
  }
  assert.ok(revived > 0, 'AI teams do revive each other')
})

test('reviving wins over the gate prompt', () => {
  const s = quiet()
  run(s, 12)
  s.ai.update = () => {}
  const c = mine(s)[0]
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  at(s.player, 0, 0, WORLD.halfD - 1.5)
  at(c, 0, 1, WORLD.halfD - 1.5)
  s.buildGrid()
  assert.match(s.playerPrompt({}).type, /gate/)
  s.down(c, foe)
  s.buildGrid()
  assert.equal(s.playerPrompt({}).type, 'revive')
})

test('kick launches a downed enemy but not through a closed gate', () => {
  const s = quiet()
  s.machines[0].hold = true
  s.ai.update = () => {}
  openGate(s, false)
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  at(s.player, 0, 0, WORLD.halfD - 3)
  at(foe, 0, 0, WORLD.halfD - 1.6)
  s.down(foe, s.player)
  s.player.intent.kick = true
  run(s, 1.5)
  assert.ok(localV(BASES[0], foe.x, foe.z) > WORLD.halfD - 1.4 && localV(BASES[0], foe.x, foe.z) < WORLD.halfD)
  at(s.player, 0, 5, 5)
  at(foe, 0, 5, 3.8)
  s.player.intent.kick = true
  run(s, 1.2)
  assert.ok(Math.hypot(foe.x - s.player.x, foe.z - s.player.z) > 3)
  assert.equal(foe.state, LIFE.DOWNED)
})

test('tutorial runs from pad to Katana with a simple scripted player', () => {
  const s = new Sim({ seed: 3 })
  const seen = new Set()
  assert.equal(s.teams[0].cash, 30)
  let katana = 0
  for (let i = 0; i < 60 * 400 && !katana; i++) {
    seen.add(s.director.stage)
    drive(s)
    s.step(SIM.step)
    if (s.director.stage === 'fight') assert.ok(s.gates[0].want, 'gate stays open during the fight')
    for (let e = 0; e < s.eventCount; e++) if (s.events[e].type === 'weapon') katana = s.time
    s.eventCount = 0
  }
  assert.deepEqual([...seen], ['pad', 'build', 'clone', 'fight', 'celebrate', 'goals'])
  assert.ok(katana > 0, 'earned the Katana')
  assert.equal(s.player.weapon, 'katana')
  console.log(`   katana after ${katana.toFixed(0)} s, cash $${s.teams[0].cash}`)
})

// Walks at the nearest target and swings.
import { nextWaypoint, reachable } from '../src/sim/nav.js'
function drive(s) {
  const p = s.player
  const it = p.intent
  let tx = worldX(BASES[0], WORLD.pad.u, WORLD.pad.v)
  let tz = worldZ(BASES[0], WORLD.pad.u, WORLD.pad.v)
  if (!['pad', 'build', 'clone'].includes(s.director.stage)) {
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
  nextWaypoint(p.x, p.z, tx, tz, s.gates, w)
  const d = Math.hypot(w.x - p.x, w.z - p.z)
  it.mx = d > 0.2 ? (w.x - p.x) / d : 0
  it.mz = d > 0.2 ? (w.z - p.z) / d : 0
}

test('10-minute battles: capacity, fences, map edge, stuck characters, closed gates', () => {
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    const s = new Sim({ seed, save: DONE })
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
        assert.ok(s.cloneCount(t) <= 3)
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
})
