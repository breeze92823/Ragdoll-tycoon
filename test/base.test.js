// Base levels, machines, clone types, the cauldron, saving and the wire format.
import test from 'node:test'
import assert from 'node:assert/strict'
import { BASE_LEVELS, CLONE_TYPES, KINDS, LIFE, MUTATIONS, SIM, WORLD } from '../src/config.js'
import { Sim } from '../src/sim/sim.js'
import { assignClone, buyClone, evolve, guideStage, MAX_LEVEL, MUT_KEYS, owns, rollMutation, setLevel, SLOTS, statsOf, TYPE_KEYS, unlockLevel, usedCapacity } from '../src/sim/base.js'
import { BASES, worldX, worldZ } from '../src/sim/layout.js'
import { copyEvent, decodeSnapshot, encodeSnapshot } from '../src/sim/protocol.js'

const OLD = { v: 1, tutorialDone: true, cash: 700, kills: 41, goal: 2, goalKills: 7, weapon: 'katana' }
const READY = { ...OLD, cash: 0, clones: ['clone', 'boxer'], cauldron: true, machines: ['clone'] }
const quiet = (save = READY) => {
  const s = new Sim({ seed: 4, save })
  s.ai.populate = () => {}
  for (let i = 1; i < 5; i++) {
    for (const m of s.machines[i]) m.hold = true
    Object.assign(s.fighters[s.teams[i].hero], { state: LIFE.DEAD, respawnT: 1e9 })
  }
  return s
}
const run = (s, secs, each) => {
  for (let i = 0; i < secs / SIM.step; i++) {
    s.step(SIM.step)
    each?.()
    s.eventCount = 0
  }
}
const types = (s) => s.fighters.filter((f) => f.active && f.kind === 'clone' && f.team === 0).map((f) => f.type).sort()

test('the tables hold together', () => {
  assert.equal(new Set(BASE_LEVELS.flatMap((l) => l.unlocks)).size, TYPE_KEYS.length, 'every clone type unlocks exactly once')
  assert.ok(SLOTS <= WORLD.machines.length)
  assert.equal(MUT_KEYS.reduce((n, k) => n + MUTATIONS[k].share, 0), 100)
  assert.ok(5 + 13 + 5 * BASE_LEVELS[MAX_LEVEL].capacity <= SIM.maxFighters)
  assert.equal(statsOf('clone', 'clone').hp, KINDS.clone.hp, 'the plain clone is unchanged')
})

test('evolving costs its price once, never without the cash, and stops at the last level', () => {
  const s = quiet()
  assert.equal(evolve(s, 0), '', 'the first one is free')
  const { cost } = BASE_LEVELS[2]
  s.teams[0].cash = cost - 1
  assert.equal(evolve(s, 0), 'cash')
  assert.deepEqual([s.teams[0].level, s.teams[0].cash], [1, cost - 1])
  s.teams[0].cash = cost + 5
  assert.equal(evolve(s, 0), '')
  assert.deepEqual([s.teams[0].level, s.teams[0].cash, s.teams[0].capacity], [2, 5, BASE_LEVELS[2].capacity])
  s.teams[0].cash = 1e9
  assert.equal(evolve(s, 0), '')
  assert.equal(evolve(s, 0), 'max')
  assert.equal(s.teams[0].cash, 1e9 - BASE_LEVELS[3].cost)
  run(s, 4)
  assert.ok(s.machines[0].every((m) => m.built && m.solid))
})

test('clones: locked, too expensive, bought once, and nothing before the opening fight is won', () => {
  const s = quiet()
  s.teams[0].cash = 1e6
  assert.equal(buyClone(s, 0, 'tall'), 'locked')
  assert.equal(buyClone(s, 0, 'boxer'), 'owned')
  for (const junk of ['nope', 'constructor', '__proto__', undefined, 3, {}]) assert.equal(buyClone(s, 0, junk), 'unknown')
  evolve(s, 0)
  s.teams[0].cash = CLONE_TYPES.tall.price - 1
  assert.equal(buyClone(s, 0, 'tall'), 'cash')
  s.teams[0].cash += 1
  assert.equal(buyClone(s, 0, 'tall'), '')
  assert.equal(s.teams[0].cash, 0)
  assert.equal(s.machines[0][1].type, 'tall', 'goes into the empty machine')
  assert.equal(buyClone(s, 0, 'tall'), 'owned')
  const fresh = new Sim({ seed: 1 })
  assert.equal(evolve(fresh, 0), 'early')
  assert.equal(buyClone(fresh, 0, 'boxer'), 'early')
})

test('machines: only owned clones in open slots; one type may fill several', () => {
  const s = quiet()
  assert.equal(assignClone(s, 0, 1, 'boxer'), 'locked')
  assert.equal(assignClone(s, 0, 0, 'sumo'), 'unowned')
  for (const slot of [-1, 9, 0.5, '0', undefined]) assert.equal(assignClone(s, 0, slot, 'boxer'), 'unknown')
  evolve(s, 0)
  assert.equal(assignClone(s, 0, 0, 'boxer'), '')
  assert.equal(assignClone(s, 0, 1, 'boxer'), '')
  run(s, 40)
  assert.deepEqual(types(s), Array(BASE_LEVELS[1].capacity).fill('boxer'))
})

test('all machines share the capacity, a Sumo takes two places and is not crowded out', () => {
  const s = quiet({ ...READY, baseLevel: 1, clones: ['sumo'], machines: ['clone', 'sumo'] })
  s.teams[0].capacity = 3
  let peak = 0
  const each = () => (peak = Math.max(peak, usedCapacity(s, 0)))
  run(s, 60, each)
  assert.deepEqual(types(s), ['clone', 'sumo'])
  // Three quick clones already fill the base: the Sumo gets the next places that open.
  s.fighters.forEach((f) => f.kind === 'clone' && f.team === 0 && (f.active = false))
  s.machines[0][1].hold = true
  run(s, 40, each)
  assert.deepEqual(types(s), ['clone', 'clone', 'clone'])
  s.machines[0][1].hold = false
  for (let i = 0; i < 2; i++) {
    s.fighters.find((f) => f.active && f.type === 'clone' && f.team === 0).active = false
    run(s, 20, each)
  }
  assert.deepEqual(types(s), ['clone', 'sumo'])
  assert.equal(peak, 3)
})

test('an evolved base fills up to its new capacity', () => {
  const s = quiet({ ...READY, baseLevel: 3, machines: ['clone', 'boxer', 'clone'] })
  run(s, 60)
  assert.equal(usedCapacity(s, 0), BASE_LEVELS[3].capacity)
})

test('kills pay the base bonus', () => {
  const s = quiet({ ...READY, baseLevel: 2 })
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  s.kill(foe, s.player, 0, 1, 5, false)
  assert.equal(s.teams[0].cash, 60 + BASE_LEVELS[2].killBonus)
})

test('mutations: never without a cauldron, at the level chance with one, in the right shares', () => {
  const s = quiet({ ...READY, cauldron: false })
  for (let i = 0; i < 2000; i++) assert.equal(rollMutation(s, 0), '')
  s.teams[0].cauldron = true
  for (let level = 0; level <= MAX_LEVEL; level++) {
    setLevel(s, 0, level)
    const n = 60000
    const got = Object.fromEntries(MUT_KEYS.map((k) => [k, 0]))
    let all = 0
    for (let i = 0; i < n; i++) {
      const k = rollMutation(s, 0)
      if (k) got[k]++, all++
    }
    assert.ok(Math.abs(all / n - BASE_LEVELS[level].mutation) < 0.006, `level ${level}: ${all / n}`)
    for (const k of MUT_KEYS) assert.ok(Math.abs((got[k] / all) * 100 - MUTATIONS[k].share) < 3.5, `${k}: ${got[k] / all}`)
  }
})

test('every type takes every mutation, and machines really make them', () => {
  for (const t of TYPE_KEYS) for (const m of MUT_KEYS) {
    const st = statsOf('clone', t, m)
    for (const k of ['hp', 'damage', 'speed', 'reach', 'attack', 'w', 'h', 'radius']) assert.ok(st[k] > 0 && Number.isFinite(st[k]), `${m} ${t} ${k}`)
  }
  const s = quiet({ ...READY, baseLevel: 3, machines: ['clone', 'boxer', 'clone'] })
  const seen = new Set()
  run(s, 400, () => {
    for (const f of s.fighters) if (f.active && f.kind === 'clone' && f.team === 0) seen.add(f.mut), (f.active = f.ai.modeT < 1)
  })
  assert.ok(seen.has('') && seen.size > 1)
})

test('frost slows for a moment; a medic revives faster', () => {
  const s = quiet()
  s.ai.update = () => {}
  const foe = s.spawn('brawler', -1, 0, 0, 0)
  const c = s.spawn('clone', 0, 0, 2, 0)
  c.setType('clone', 'frost')
  s.damage(c, foe, 1, 0, 1, 0, false)
  assert.ok(foe.slowT > 1)
  run(s, 2)
  assert.ok(foe.slowT <= 0)
  const time = (type) => {
    c.setType(type)
    c.x = c.z = foe.y
    Object.assign(s.player, { x: 1, z: 0, px: 1, pz: 0 })
    foe.x = 40
    s.down(s.player, foe)
    c.intent.reviveId = s.player.id
    let t = 0
    while (s.player.state === LIFE.DOWNED && t < 5) run(s, SIM.step), (t += SIM.step)
    return t
  }
  assert.ok(time('medic') < time('clone') * 0.6)
})

test('old saves keep everything they had and start as a Camp', () => {
  const s = new Sim({ seed: 2, save: OLD })
  const out = s.director.serialize()
  for (const k of ['cash', 'kills', 'goal', 'goalKills', 'weapon', 'tutorialDone']) assert.equal(out[k], OLD[k], k)
  assert.deepEqual([out.baseLevel, out.clones, out.machines, out.cauldron], [0, ['clone'], ['clone', '', ''], false])
  assert.equal(s.director.stage, 'cauldron', 'and are shown the new buildings')
  s.kill(s.spawn('brawler', -1, 0, 0, 0), s.player, 0, 1, 5, false)
  assert.equal(s.director.goalKills, 8, 'kills still count on the way')
})

test('a base survives saving; a tampered one is cut down to what its level allows', () => {
  const save = { ...OLD, baseLevel: 2, clones: ['clone', 'boxer', 'sumo', 'dwarf'], machines: ['sumo', 'dwarf', 'sumo'], cauldron: true }
  const out = new Sim({ seed: 2, save }).director.serialize()
  for (const k of ['baseLevel', 'clones', 'machines', 'cauldron']) assert.deepEqual(out[k], save[k], k)
  const bad = new Sim({ seed: 2, save: { ...OLD, baseLevel: 1, clones: ['medic', 'hacker', 'tall', null], machines: ['medic', 'tall', 'tall'], cauldron: 'yes' } }).director.serialize()
  assert.deepEqual([bad.clones, bad.machines, bad.cauldron], [['clone', 'tall'], ['clone', 'tall', ''], false])
  for (const baseLevel of [99, -4, NaN, 'x', {}]) assert.ok(BASE_LEVELS[new Sim({ save: { ...OLD, baseLevel } }).teams[0].level])
})

test('nothing stands in the gate, on a spawn point, or on another thing', () => {
  const s = quiet({ ...READY, baseLevel: MAX_LEVEL })
  const solid = [...s.blocks[0].filter((b) => !b.wall), { ...WORLD.chest }, { ...WORLD.board, r: WORLD.board.half * 0.75 }]
  const free = [WORLD.playerSpawn, WORLD.heroSpawn, { u: 0, v: WORLD.halfD }, { u: 0, v: WORLD.halfD - 3 }, { u: WORLD.cauldron.padU, v: WORLD.cauldron.padV }, ...WORLD.machines.map((m) => ({ u: m.u, v: m.v + WORLD.teamPad.dv }))]
  for (const p of free) for (const b of solid) assert.ok(Math.hypot(p.u - b.u, p.v - b.v) > b.r + 0.5, JSON.stringify([p, b]))
  solid.forEach((a, i) => solid.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.u - b.u, a.v - b.v) >= a.r + b.r - 0.35, JSON.stringify([a, b]))))
})

test('the wire carries levels, machines, types and mutations for a few bytes', () => {
  const s = new Sim({ seed: 9, save: { ...READY, baseLevel: 3, clones: TYPE_KEYS, machines: ['sumo', 'medic', 'tall'] } })
  run(s, 30)
  const c = s.fighters.find((f) => f.active && f.kind === 'clone' && f.team === 0)
  c.setType('dwarf', 'golden')
  c.slowT = 1
  setLevel(s, 2, 2)
  s.startBuild(2, 2)
  s.emit('evolve', null, null, 1, 0, 2, 0, 0, 2)
  const data = encodeSnapshot(s, [copyEvent(s.events[0])])
  assert.ok(data.length < 1900, `${data.length} bytes`)
  for (const seat of [0, 2]) {
    const snap = decodeSnapshot(data, seat)
    const local = (t) => (t - seat + 5) % 5
    for (let t = 0; t < 5; t++) {
      assert.deepEqual(snap.bases[local(t)], { level: s.teams[t].level, cauldron: s.teams[t].cauldron })
      s.machines[t].forEach((m, k) => {
        const n = snap.machines[local(t)][k]
        assert.deepEqual([n.type, n.built, n.solid, n.buildT >= 0], [m.type, m.built, m.solid, m.buildT >= 0])
        if (m.built) assert.ok(Math.abs(n.progress - m.progress) < 0.01)
      })
    }
    const f = snap.fighters.find((q) => q?.uid === c.uid)
    assert.deepEqual([f.type, f.mut, f.slowed, f.team], ['dwarf', 'golden', true, local(0)])
    assert.deepEqual([snap.events[0].type, snap.events[0].v], ['evolve', local(2)])
  }
  console.log(`   full map snapshot: ${data.length} bytes, ${s.aliveCount()} characters`)
})
