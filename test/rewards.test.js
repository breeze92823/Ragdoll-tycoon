// Clone Training, the promised mutant, varied goals, kill sprees, the crown and the Golden Brawler.
import test from 'node:test'
import assert from 'node:assert/strict'
import { AI, BASE_LEVELS, BOUNTY, CLONE_TYPES, ECONOMY, FIRST_MUTANT, GOAL_LOOP, GOALS, GOLDEN, KINDS, LIFE, SIM, TRAINING } from '../src/config.js'
import { Sim } from '../src/sim/sim.js'
import { MAX_TRAINING, nextUnlock, readTraining, rollMutation, statsOf, trainClone, trainingCode, trainingOf, TYPE_KEYS, usedCapacity } from '../src/sim/base.js'
import { goalAt, goalText } from '../src/sim/rewards.js'
import { MpDirector } from '../src/sim/mpdirector.js'
import { copyEvent, decodeSnapshot, encodeSnapshot } from '../src/sim/protocol.js'

const SAVE = { tutorialDone: true, cash: 0, kills: 0, goal: 0, goalKills: 0, weapon: 'katana', baseLevel: 3, clones: TYPE_KEYS, machines: ['clone', 'boxer', 'tall'], cauldron: true }
const quiet = (save) => {
  const s = new Sim({ seed: 4, save: { ...SAVE, ...save } })
  s.ai.populate = () => {}
  for (let i = 1; i < 5; i++) for (const m of s.machines[i]) m.hold = true
  return s
}
const run = (s, secs) => {
  const seen = []
  for (let i = 0; i < secs / SIM.step; i++) {
    s.step(SIM.step)
    for (let e = 0; e < s.eventCount; e++) seen.push({ ...s.events[e] })
    s.eventCount = 0
  }
  return seen
}
const events = (s) => {
  const out = s.events.slice(0, s.eventCount).map((e) => ({ ...e }))
  s.eventCount = 0
  return out
}
const brawler = (s) => s.spawn('brawler', -1, 0, 0, 0)
const kill = (s, t, by, finished = false) => s.kill(t, by, 0, 1, 5, finished)
const hero = (s, i) => s.fighters[s.teams[i].hero]

// --- Training ---
test('training costs its price, stops at the top, and improves clones already out there', () => {
  const s = quiet({ cash: TRAINING.prices.reduce((a, b) => a + b, 0) })
  run(s, 12)
  const c = s.fighters.find((f) => f.active && f.type === 'boxer' && f.team === 0)
  c.hp = 20
  const before = { max: c.maxHp, damage: c.stats.damage }
  for (let l = 0; l < MAX_TRAINING; l++) assert.equal(trainClone(s, 0, 'boxer'), '')
  assert.equal(s.teams[0].cash, 0)
  assert.equal(trainClone(s, 0, 'boxer'), 'max')
  assert.equal(trainClone(s, 0, 'tall'), 'cash')
  assert.equal(c.maxHp, statsOf('clone', 'boxer', '', MAX_TRAINING).hp)
  assert.equal(c.hp, 20 + c.maxHp - before.max, 'wounds stay, the gain is added')
  assert.ok(Math.abs(c.stats.damage / before.damage - (1 + TRAINING.step * MAX_TRAINING)) < 1e-9)
  assert.equal(statsOf('clone', 'boxer').hp, before.max, 'untrained clones elsewhere are unchanged')
})

test('training is refused for unknown and unowned types and before the first fight is won', () => {
  const s = quiet({ cash: 1e6, clones: ['clone'], machines: ['clone'] })
  for (const t of ['nope', undefined, 'constructor']) assert.equal(trainClone(s, 0, t), 'unknown')
  assert.equal(trainClone(s, 0, 'medic'), 'unowned')
  const fresh = new Sim({ seed: 1 })
  fresh.teams[0].cash = 1e6
  assert.equal(trainClone(fresh, 0, 'clone'), 'early')
  assert.equal(fresh.teams[0].cash, 1e6)
})

test('new clones are trained, a downed one is not healed by training', () => {
  const s = quiet({ cash: 1e6, training: { clone: 5 } })
  run(s, 10)
  const c = s.fighters.find((f) => f.active && f.type === 'clone' && f.team === 0 && !f.mut)
  assert.equal(c.maxHp, Math.round(KINDS.clone.hp * (1 + 5 * TRAINING.step)))
  c.hp = 0
  s.down(c, brawler(s))
  trainClone(s, 0, 'clone')
  assert.deepEqual([c.hp, c.state], [0, LIFE.DOWNED])
})

test('training survives saving and the wire; a tampered save is cut down', () => {
  const s = quiet({ training: { clone: 3, boxer: 10 } })
  const again = quiet(JSON.parse(JSON.stringify(s.director.serialize())))
  assert.deepEqual([trainingOf(again.teams[0], 'clone'), trainingOf(again.teams[0], 'boxer'), trainingOf(again.teams[0], 'tall')], [3, 10, 0])
  readTraining(again.teams[1], trainingCode(s.teams[0]))
  assert.deepEqual([...again.teams[1].training], [...s.teams[0].training])
  const bad = quiet({ baseLevel: 0, clones: ['clone'], training: { clone: 99, medic: 10, boxer: -2, tall: 'x' } })
  assert.equal(trainingOf(bad.teams[0], 'clone'), MAX_TRAINING)
  assert.equal(bad.teams[0].training.reduce((a, b) => a + b, 0), MAX_TRAINING, 'nothing for types it does not own')
})

test('the unlock bar: the cheapest thing out of reach, then training, then nothing', () => {
  const s = quiet({ cash: 3000, baseLevel: 1, clones: ['clone', 'boxer'], machines: ['clone'] })
  assert.deepEqual(nextUnlock(s, 0), { name: 'Sumo Clone', price: CLONE_TYPES.sumo.price, ready: 1 })
  s.teams[0].cash = 5000
  assert.deepEqual(nextUnlock(s, 0), { name: 'Fort', price: BASE_LEVELS[2].cost, ready: 2 })
  s.teams[0].cash = 1e6
  assert.deepEqual(nextUnlock(s, 0), { name: 'Fort', price: BASE_LEVELS[2].cost, ready: 3 }, 'all within reach')
  const all = quiet({ cash: 0 })
  assert.deepEqual(nextUnlock(all, 0), { name: 'Clone Training 1', price: TRAINING.prices[0], ready: 0 })
  all.teams[0].training.fill(MAX_TRAINING)
  assert.equal(nextUnlock(all, 0), null)
})

// --- Room for everybody ---
test('full armies and every Brawler fill the fighter pool exactly', () => {
  const top = BASE_LEVELS.at(-1).capacity
  assert.deepEqual(BASE_LEVELS.map((l) => l.capacity), [4, 4, 5, 6])
  assert.equal(5 * (1 + top) + AI.brawlers, SIM.maxFighters)
})

// --- The promised mutant ---
test('the first mutant comes by the fifth clone after building the cauldron, once', () => {
  const s = quiet({ cauldron: false })
  s.rng = () => 0.999 // never lucky
  const roll = (n) => Array.from({ length: n }, () => rollMutation(s, 0))
  assert.ok(roll(9).every((m) => !m), 'not before the cauldron')
  Object.assign(s.teams[0], { cauldron: true, brews: 0 })
  const got = roll(30)
  assert.equal(got.findIndex(Boolean), FIRST_MUTANT - 1)
  assert.equal(got.filter(Boolean).length, 1)
})

test('the count is saved; an early mutant or an older cauldron settles it', () => {
  const s = quiet({ brews: 3 })
  assert.equal(s.director.serialize().brews, 3)
  assert.equal(quiet().teams[0].brews, -1, 'saves from before: nothing promised')
  assert.equal(quiet({ brews: 3, cauldron: false }).teams[0].brews, -1)
  s.rng = () => 0
  assert.ok(rollMutation(s, 0))
  assert.equal(s.teams[0].brews, -1)
  assert.ok(s.teams.slice(1).every((t) => t.brews === -1), 'bots roll as before')
})

// --- Goals ---
test('goals: every kind counts its own deed, and the list goes round after the last', () => {
  const s = quiet({ goal: 4 })
  const d = s.director
  const at = (kind) => assert.equal(goalAt(d.goal).kind, kind)
  at('revives')
  kill(s, brawler(s), s.player)
  assert.equal(d.goalKills, 0, 'a kill does not count as a revive')
  run(s, 12)
  for (let i = 0; i < 5; i++) d.onDeed(0, 'revives')
  assert.equal(s.teams[0].cash >= 2000, true)
  at('heroes')
  for (let i = 0; i < 3; i++) {
    kill(s, hero(s, 1), s.player)
    hero(s, 1).state = LIFE.HEALTHY
  }
  at('mutants')
  d.onDeed(0, 'mutants')
  at('cloneKills')
  const c = s.fighters.find((f) => f.active && f.kind === 'clone' && f.team === 0)
  kill(s, brawler(s), s.player)
  assert.equal(d.goalKills, 0)
  for (let i = 0; i < 40; i++) kill(s, brawler(s), c)
  at('finishes')
  kill(s, brawler(s), s.player, false)
  assert.equal(d.goalKills, 0)
  for (let i = 0; i < 20; i++) kill(s, brawler(s), s.player, true)
  at('kills')
  d.goalKills = goalAt(d.goal).n - 1
  kill(s, brawler(s), s.player)
  assert.equal(d.goal, GOALS.length)
  assert.equal(goalAt(d.goal), GOALS[GOAL_LOOP], 'round again')
  for (let g = 0; g < 40; g++) assert.ok(goalText(goalAt(g)).length > 5)
})

test('one kill counts once, even when it finishes a goal the next one would count too', () => {
  const s = quiet({ goal: 3, goalKills: 99 })
  kill(s, brawler(s), s.player)
  assert.deepEqual([s.director.goal, s.director.goalKills], [4, 0])
})

test('reviving a clone and growing a mutant count through the real game', () => {
  const s = quiet({ goal: 4 })
  run(s, 10)
  const c = s.fighters.find((f) => f.active && f.kind === 'clone' && f.team === 0)
  c.hp = 0
  s.down(c, brawler(s))
  s.fighters.filter((f) => f.kind === 'brawler').forEach((f) => (f.active = false))
  s.ai.reviveJob = () => false
  Object.assign(s.player, { x: c.x + 0.8, z: c.z })
  s.player.intent.reviveId = c.id
  run(s, 2.5)
  assert.equal(c.state < LIFE.DOWNED, true)
  assert.equal(s.director.goalKills, 1)
  const m = quiet({ goal: 6, brews: 4 })
  assert.equal(goalAt(m.director.goal).kind, 'mutants')
  run(m, 10)
  assert.equal(m.director.goal, 7)
})

test('an old save with more kills than its goal now needs still has one step to go', () => {
  const s = quiet({ goal: 5, goalKills: 80 })
  assert.equal(s.director.goalKills, goalAt(5).n - 1)
})

// --- Sprees and the crown ---
test('sprees are announced at their marks and end with a death', () => {
  const s = quiet()
  for (let i = 0; i < 25; i++) kill(s, brawler(s), s.player)
  assert.deepEqual(events(s).filter((e) => e.type === 'spree').map((e) => e.v), [10, 25])
  assert.equal(s.crown, 0)
  kill(s, s.player, brawler(s))
  assert.equal(s.teams[0].spree, 0)
  assert.equal(s.crown, -1)
})

test('the crown goes to the longest spree and pays whoever takes it, once', () => {
  const s = quiet()
  for (let i = 0; i < BOUNTY.min; i++) kill(s, brawler(s), hero(s, 1))
  assert.equal(s.crown, 1)
  for (let i = 0; i < BOUNTY.min; i++) kill(s, brawler(s), hero(s, 2))
  assert.equal(s.crown, 1, 'a tie changes nothing')
  kill(s, brawler(s), hero(s, 2))
  assert.equal(s.crown, 2)
  events(s)
  const cash = s.teams[0].cash
  kill(s, hero(s, 2), s.player)
  const got = events(s)
  assert.deepEqual(got.filter((e) => e.type === 'bonus').map((e) => [e.text, e.v]), [['bounty', BOUNTY.reward]])
  assert.equal(s.teams[0].cash - cash, BOUNTY.reward + got.filter((e) => e.type === 'cash').reduce((n, e) => n + e.v, 0))
  assert.equal(s.crown, 1, 'the next in line wears it')
  const other = quiet()
  kill(other, hero(other, 2), other.player)
  assert.equal(events(other).some((e) => e.type === 'bonus'), false, 'no crown, no bounty')
})

// --- The Golden Brawler ---
test('one Golden Brawler at a time, in the place of a plain one, after the wait', () => {
  const s = new Sim({ seed: 4, save: SAVE })
  s.kill = () => {} // nobody ever dies
  const golden = () => s.fighters.filter((f) => f.alive && f.kind === 'brawler' && f.mut)
  s.ai.goldenT = 30
  run(s, 29)
  assert.equal(golden().length, 0)
  for (const f of s.fighters) if (f.kind === 'brawler') f.active = false // room for new ones
  run(s, 10)
  assert.equal(golden().length, 1)
  assert.equal(golden()[0].maxHp, KINDS.brawler.hp * GOLDEN.hp)
  assert.ok(s.fighters.filter((f) => f.active && f.kind === 'brawler').length <= AI.brawlers)
  golden()[0].active = false
  s.fighters.find((f) => f.active && f.kind === 'brawler').active = false
  run(s, 5)
  assert.equal(golden().length, 0)
  assert.ok(s.ai.goldenT > GOLDEN.every[0] - 6 && s.ai.goldenT <= GOLDEN.every[1])
})

test('the Golden Brawler pays its killer flat, and bots leave it alone at first', () => {
  const s = quiet()
  const g = brawler(s)
  s.ai.gild(g)
  events(s)
  assert.equal(s.ai.allowed(hero(s, 1), g), false)
  assert.equal(s.ai.allowed(s.player, g), true)
  g.lastAttacker = hero(s, 1).id
  g.bait = 0
  assert.equal(s.ai.allowed(hero(s, 1), g), true)
  s.director.streak = 3
  s.director.streakT = 5
  kill(s, g, s.player)
  assert.deepEqual(events(s).filter((e) => e.type === 'bonus').map((e) => [e.text, e.v]), [['golden', GOLDEN.reward]])
  const cash = s.teams[1].cash
  const h = brawler(s)
  s.ai.gild(h)
  kill(s, h, hero(s, 1))
  assert.equal(s.teams[1].cash - cash, GOLDEN.reward + ECONOMY.heroKill + BASE_LEVELS[s.teams[1].level].killBonus)
})

// --- In a room ---
test('a room pays bonuses and goals to the right seat, and resets sprees with the seat', () => {
  const s = new Sim({ seed: 7 })
  const mp = new MpDirector(s)
  s.ai.populate = () => {}
  mp.join(2, { ...SAVE, goal: 5, goalKills: 2 }, 'Ann')
  const g = brawler(s)
  s.ai.gild(g)
  s.privs.length = 0
  kill(s, g, hero(s, 2))
  assert.deepEqual(s.privs.filter(([, e]) => e.type === 'bonus').map(([t, e]) => [t, e.text, e.v]), [[2, 'golden', GOLDEN.reward]])
  kill(s, hero(s, 1), hero(s, 2))
  assert.equal(mp.seats[2].goal, 6)
  assert.ok(s.privs.some(([t, e]) => t === 2 && e.type === 'goal' && e.v === 2500))
  mp.onDeed(1, 'revives') // a bot: nothing to count
  assert.equal(mp.seats[2].earned.cash, s.teams[2].cash, 'everything paid is counted for the stats')
  for (let i = 0; i < 12; i++) kill(s, brawler(s), hero(s, 2))
  assert.equal(s.crown, 2)
  mp.bot(2)
  assert.deepEqual([s.crown, s.teams[2].spree], [-1, 0])
  assert.equal(s.teams[2].training.every((l) => !l), true)
})

test('the wire carries the crown, the Golden Brawler and the new events, turned per seat', () => {
  const s = quiet()
  const g = brawler(s)
  s.ai.gild(g)
  s.crown = 3
  events(s)
  s.emit('crown', hero(s, 3), null, 0, 1, 0, 0, 0, 3)
  s.emit('spree', hero(s, 3), null, 0, 1, 0, 0, 0, 100)
  s.emit('train', null, null, 0, 0, 0, 0, 0, 0, false, 'boxer')
  const sent = s.events.slice(0, 3).map(copyEvent)
  for (const seat of [0, 2]) {
    const snap = decodeSnapshot(encodeSnapshot(s, sent), seat)
    const local = (t) => (t - seat + 5) % 5
    assert.equal(snap.crown, local(3))
    const f = snap.fighters.find((q) => q?.uid === g.uid)
    assert.deepEqual([f.kind, f.mut, f.type, f.maxHp], ['brawler', 'golden', '', KINDS.brawler.hp * GOLDEN.hp])
    assert.deepEqual(snap.events.map((e) => [e.type, e.v, e.text]), [['crown', local(3), ''], ['spree', 100, ''], ['train', local(0), 'boxer']])
    assert.ok(snap.fighters.filter((q) => q && q.uid !== g.uid && q.kind === 'brawler').every((q) => !q.mut))
  }
  s.crown = -1
  assert.equal(decodeSnapshot(encodeSnapshot(s, []), 2).crown, -1)
})

test('an army never outgrows its base while training and mutating', () => {
  const s = new Sim({ seed: 8, save: { ...SAVE, cash: 1e7, machines: ['sumo', 'dwarf', 'medic'] } })
  for (let i = 0; i < 60 * 60; i++) {
    if (i % 300 === 0) for (const k of TYPE_KEYS) trainClone(s, 0, k)
    s.step(SIM.step)
    s.eventCount = 0
    assert.ok(usedCapacity(s, 0) <= s.teams[0].capacity)
    for (const f of s.fighters) if (f.alive) assert.ok(f.hp <= f.maxHp + 1e-6)
  }
})
