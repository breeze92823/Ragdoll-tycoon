// The daily chest and quests, on a server room's rules with a clock the test controls.
import test from 'node:test'
import assert from 'node:assert/strict'
import { DAILY, SIM, SPREES, WORLD } from '../src/config.js'
import { BASES, worldX, worldZ } from '../src/sim/layout.js'
import { TYPE_KEYS } from '../src/sim/base.js'
import { chestPay, countQuests, dayOf, loadDaily, newDay, questDone, questSize } from '../src/sim/daily.js'
import { MpDirector } from '../src/sim/mpdirector.js'
import { goalText } from '../src/sim/rewards.js'
import { Sim } from '../src/sim/sim.js'

const DAY = 86_400_000
const SAVE = { tutorialDone: true, cash: 0, kills: 0, goal: 3, goalKills: 0, weapon: 'katana', baseLevel: 1, clones: TYPE_KEYS, machines: ['clone', 'boxer'], cauldron: true }
const quests = (...ids) => ids.map((id) => ({ id, n: 0 }))
function room(save = {}, member = true) {
  const s = new Sim({ seed: 7 })
  const mp = new MpDirector(s)
  s.ai.populate = () => {}
  const clock = { t: 20000 * DAY + 5000 }
  mp.now = () => clock.t
  mp.join(0, { ...SAVE, ...save }, 'Ann')
  mp.seats[0].member = member
  s.privs.length = 0
  const h = s.fighters[s.teams[0].hero]
  const toChest = () => Object.assign(h, { x: worldX(BASES[0], 9.6, 10), z: worldZ(BASES[0], 9.6, 10) })
  const paid = (type) => s.privs.filter(([i, e]) => i === 0 && e.type === type).map(([, e]) => (e.text ? [e.text, e.v] : e.v))
  return { s, mp, h, clock, toChest, paid, d: mp.seats[0].daily }
}
const run = (s, secs) => {
  for (let i = 0; i < secs / SIM.step; i++) s.step(SIM.step), (s.eventCount = 0)
}
const kill = (s, by, finished = false, t = s.spawn('brawler', -1, 0, 0, 0)) => s.kill(t, by, 0, 1, 5, finished)

test('the chest pays its row, one a day; a missed day costs nothing, and the row starts again', () => {
  const { s, mp, clock, toChest, paid } = room()
  toChest()
  for (let i = 0; i < DAILY.chest.length + 1; i++) {
    assert.equal(mp.dailyView(0).ready, true)
    assert.equal(mp.openChest(0), '')
    assert.equal(mp.openChest(0), 'opened')
    assert.equal(mp.dailyView(0).ready, false)
    clock.t += i === 2 ? 5 * DAY : DAY
  }
  assert.deepEqual(paid('chest'), [...DAILY.chest, DAILY.chest[0]])
  assert.equal(s.teams[0].cash, paid('chest').reduce((a, b) => a + b, 0))
  clock.t -= 30 * DAY
  assert.equal(mp.openChest(0), 'opened', 'a clock set back gives nothing')
})

test('the chest is refused from afar, to guests, while down, and before the first steps are done', () => {
  const { mp, h, toChest } = room()
  assert.equal(mp.openChest(0), 'far')
  toChest()
  h.state = 2
  assert.equal(mp.openChest(0), 'far')
  h.state = 0
  mp.seats[0].stage = 'machine'
  assert.equal(mp.openChest(0), 'early')
  assert.equal(mp.dailyView(0), null)
  const g = room({}, false)
  g.toChest()
  assert.equal(g.mp.openChest(0), 'guest')
  assert.equal(g.mp.dailyView(0).ready, false)
  assert.equal(g.mp.openChest(3), 'early', 'a bot has none')
  assert.ok(WORLD.chest.reach > WORLD.chest.r + 0.5, 'reachable around its collision')
})

test('new quests with the UTC day, one per group, never the same two days running', () => {
  assert.equal(dayOf(Date.UTC(2026, 11, 25, 23, 59, 59)) + 1, dayOf(Date.UTC(2026, 11, 26)))
  let x = 1
  const rng = () => ((x = (x * 16807) % 2147483647) / 2147483647)
  const d = loadDaily(null, 100, rng)
  const seen = new Set()
  for (let day = 101; day < 200; day++) {
    const before = d.quests.map((q) => q.id)
    assert.equal(newDay(d, day, rng), true)
    assert.equal(newDay(d, day, rng), false)
    Object.values(DAILY.quests).forEach((g, i) => assert.ok(d.quests[i].id in g && d.quests[i].n === 0))
    assert.ok(d.quests.every((q) => !before.includes(q.id)))
    d.quests.forEach((q) => seen.add(q.id))
  }
  assert.equal(seen.size, 9, 'every quest comes up')
  for (const id of seen) assert.ok(goalText({ kind: id, n: questSize(id) }).length > 8)
})

test('midnight changes the quests of somebody who is playing', () => {
  const { s, mp, clock } = room()
  const before = mp.seats[0].daily.quests.map((q) => q.id)
  run(s, 1)
  assert.deepEqual(mp.seats[0].daily.quests.map((q) => q.id), before)
  clock.t += DAY
  run(s, 1)
  assert.ok(mp.seats[0].daily.quests.every((q) => !before.includes(q.id)))
})

test('quests pay once each by base level, then the bonus, untouched by cash events', () => {
  const { s, mp, h, d, paid } = room({ goal: 5 })
  s.cashMult = 2
  d.quests = quests('kills', 'cloneKills', 'triples')
  for (const [k, n] of [['kills', 45], ['cloneKills', 30]]) for (let i = 0; i < n; i++) mp.quest(0, [k])
  assert.deepEqual(paid('quest'), [['kills', 1500], ['cloneKills', 1500]])
  const { cash } = s.teams[0]
  for (let i = 0; i < 9; i++) {
    mp.seats[0].multi = i % 3
    mp.seats[0].multiT = 9
    kill(s, h)
  }
  assert.deepEqual(paid('quest').slice(2), [['triples', 1500], ['all', 3000]])
  assert.equal(s.teams[0].cash - cash, 4500 + paid('cash').reduce((a, b) => a + b, 0) + paid('goal').reduce((a, b) => a + b, 0))
  assert.ok(d.quests.every((q) => q.n === questSize(q.id)))
  assert.equal(mp.seats[0].earned.cash, s.teams[0].cash)
})

test('the pay table: what the list promises for a whole day', () => {
  assert.deepEqual(DAILY.pay.map((p) => p * (3 + DAILY.all)), [2500, 7500, 10000, 12500])
})

test('every deed reaches its quest through the real game', () => {
  const r = room()
  const { s, mp, h } = r
  const n = (id) => mp.seats[0].daily.quests.find((q) => q.id === id).n
  const set = (...ids) => (mp.seats[0].daily.quests = quests(...ids))
  run(s, 1)
  set('kills', 'armies', 'sprees')
  assert.equal(n('armies'), 0)
  for (let i = 0; i < SPREES[0]; i++) kill(s, h)
  assert.deepEqual([n('kills'), n('sprees')], [SPREES[0], 1])
  for (const m of s.machines[0]) m.fast = true
  for (let i = 0; i < 40 && !n('armies'); i++) run(s, 1)
  assert.equal(n('armies'), 1)
  const c = s.fighters.find((f) => f.alive && f.kind === 'clone' && f.team === 0)
  set('finishes', 'cloneKills', 'trophies')
  kill(s, h, true)
  kill(s, h, false)
  kill(s, c)
  assert.deepEqual([n('finishes'), n('cloneKills'), n('trophies')], [1, 1, 0])
  const g = s.spawn('brawler', -1, 0, 0, 0)
  s.ai.gild(g)
  kill(s, h, false, g)
  assert.equal(n('trophies'), 1)
  set('heroes', 'revives', 'trophies')
  s.crown = 2
  kill(s, h, false, s.fighters[s.teams[2].hero])
  assert.deepEqual([n('heroes'), n('trophies')], [1, 1], 'the crown holder counts too')
  mp.onDeed(0, 'revives')
  assert.equal(n('revives'), 1)
})

test('an army of Sumos counts as full with one place over', () => {
  const { s, mp } = room({ baseLevel: 2, machines: ['sumo', 'sumo', ''] })
  mp.seats[0].daily.quests = quests('kills', 'armies', 'sprees')
  for (const m of s.machines[0]) m.fast = true
  run(s, 25)
  assert.equal(mp.seats[0].daily.quests[1].n, 1)
})

test('nothing counts before the first steps are done, or for a bot', () => {
  const { s, mp, h } = room()
  mp.seats[0].daily.quests = quests('kills', 'armies', 'sprees')
  mp.seats[0].stage = 'boxer'
  kill(s, h)
  assert.equal(mp.seats[0].daily.quests[0].n, 0)
  mp.quest(2, ['kills'])
})

test('a save brings back the day; an odd or old one starts new quests and keeps the chest', () => {
  const { mp, d } = room()
  d.quests[0].n = 2
  Object.assign(d, { chest: 4, chestDay: 20000 })
  const saved = JSON.parse(JSON.stringify(mp.serialize(0).daily))
  assert.deepEqual(room({ daily: saved }).d, d)
  assert.notEqual(mp.serialize(0).daily, d, 'a copy: later play does not change it')
  for (const bad of [undefined, null, 'x', { quests: 'x' }, { ...saved, quests: quests('kills') }, { ...saved, quests: quests('nope', 'constructor', 'x') }, { ...saved, quests: [null, null, null] }]) {
    const n = room({ daily: bad }).d
    assert.equal(n.quests.length, 3)
    assert.ok(n.quests.every((q) => questSize(q.id) > 0 && !questDone(q)))
  }
  const later = room({ daily: { ...saved, day: 19990 } }).d
  assert.deepEqual([later.day, later.chest, later.chestDay], [20000, 4, 20000])
  assert.equal(chestPay(4), DAILY.chest[4])
  assert.deepEqual(countQuests({ quests: quests('kills') }, ['heroes']), [])
})

test('the prompt offers the chest only while it is ready and near', () => {
  const s = new Sim({ seed: 1, save: SAVE })
  const out = {}
  Object.assign(s.player, { x: worldX(BASES[0], 9.6, 10), z: worldZ(BASES[0], 9.6, 10) })
  assert.notEqual(s.playerPrompt(out).type, 'chest', 'none in solo play')
  s.director.daily = { ready: true }
  assert.equal(s.playerPrompt(out).type, 'chest')
  s.director.daily.ready = false
  assert.notEqual(s.playerPrompt(out).type, 'chest')
})
