// Bot levels in server rooms: around the players' average. Run: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { BASE_LEVELS, LIFE, ROOM_BOTS, SIM, WORLD } from '../src/config.js'
import { Sim } from '../src/sim/sim.js'
import { MpDirector } from '../src/sim/mpdirector.js'
import { evolve, usedCapacity } from '../src/sim/base.js'
import { BASES, worldX, worldZ } from '../src/sim/layout.js'

const save = (baseLevel) => ({ tutorialDone: true, cash: 0, baseLevel })
// Players of these levels on the first seats. Nobody fights: tests decide who is dead.
const room = (...levels) => {
  const s = new Sim({ seed: 3 })
  const mp = new MpDirector(s)
  s.ai.update = () => {}
  levels.forEach((l, i) => mp.join(i, save(l), `P${i}`))
  return { s, mp, hero: (i) => s.fighters[s.teams[i].hero] }
}
const run = (s, secs, each) => {
  for (let i = 0; i < secs / SIM.step; i++) {
    s.step(SIM.step)
    each?.()
    s.eventCount = s.privs.length = 0
  }
}
const kill = (f) => {
  f.state = LIFE.DEAD
  f.respawnT = 1e9
}
const killBots = ({ s, mp, hero }) => s.teams.forEach((t, i) => mp.seats[i] || kill(hero(i)))
const bots = ({ s, mp }) => s.teams.filter((t, i) => !mp.seats[i]).map((t) => t.level)
const sorted = (list) => [...list].sort((a, b) => a - b)
const SETTLED = ROOM_BOTS.settle + ROOM_BOTS.check + 0.1

test('bots aim for the average, a little spread, and never above the strongest player', () => {
  for (const [levels, want] of [
    [[0], [0, 0, 0, 0]],
    [[1], [0, 1, 1, 1]],
    [[3], [2, 3, 3, 3]],
    [[0, 0, 0], [0, 0]],
    [[3, 0, 0], [0, 1]],
    [[3, 3, 0], [1, 2]],
    [[3, 0], [0, 1, 2]],
    [[3, 2, 2, 2], [2]],
    [[1, 2, 3, 0, 1], []],
  ]) {
    const { mp } = room(...levels)
    assert.deepEqual(sorted(mp.botTargets().filter((l) => l >= 0)), want, `players ${levels}`)
  }
})

test('the first player finds the bots at the right level', () => {
  const r = room(3)
  assert.deepEqual(sorted(bots(r)), [2, 3, 3, 3])
  for (let i = 1; i < 5; i++) assert.equal(r.s.machines[i].filter((m) => m.built && m.type).length, BASE_LEVELS[r.s.teams[i].level].machines)
})

test('after a beginner joins, one bot moves by one level at a time', () => {
  const r = room(3)
  const { s, mp } = r
  mp.join(1, save(0), 'New')
  killBots(r)
  const start = bots(r)
  run(s, ROOM_BOTS.settle - 0.5)
  assert.deepEqual(bots(r), start, 'waits for the room to settle')
  let last = start
  let changedAt = -Infinity
  run(s, 80, () => {
    const now = bots(r)
    const moved = now.map((l, k) => Math.abs(l - last[k])).filter(Boolean)
    if (!moved.length) return
    assert.deepEqual(moved, [1])
    assert.ok(s.time - changedAt >= ROOM_BOTS.gap - 0.01)
    changedAt = s.time
    last = now
  })
  assert.deepEqual(sorted(bots(r)), [0, 1, 2])
})

test('bots follow when a player evolves', () => {
  const r = room(0, 0, 0, 0)
  killBots(r)
  for (let i = 0; i < 4; i++) {
    r.mp.seats[i].stage = 'goals'
    assert.equal(evolve(r.s, i), '')
  }
  run(r.s, SETTLED)
  assert.deepEqual(bots(r), [1])
})

test('a base never changes while its hero lives, or with a player in or beside it', () => {
  const r = room(3)
  const { s, mp, hero } = r
  mp.join(1, save(0), 'New')
  const start = bots(r)
  run(s, SETTLED + ROOM_BOTS.gap)
  assert.deepEqual(bots(r), start, 'heroes alive')
  kill(hero(2)) // the only base that may change
  const put = (f, u, v) => {
    f.x = f.px = worldX(BASES[2], u, v)
    f.z = f.pz = worldZ(BASES[2], u, v)
  }
  const before = s.teams[2].level
  for (const [u, v] of [[0, 0], [0, WORLD.halfD + ROOM_BOTS.clear - 0.5]]) {
    put(hero(0), u, v)
    assert.equal(mp.unwatched(2), false)
  }
  run(s, 1, () => put(hero(0), 0, 0))
  assert.equal(s.teams[2].level, before, 'player inside')
  put(hero(0), 0, WORLD.halfD + 12)
  run(s, 1)
  assert.equal(Math.abs(s.teams[2].level - before), 1, 'free to change once they left')
})

test('a leaving player is replaced at the level of those who stay', () => {
  const r = room(3, 0, 0, 0, 0)
  r.mp.bot(0)
  assert.equal(r.s.teams[0].level, 0)
})

test('a base that lost levels makes no clones until its army fits again', () => {
  const r = room(3)
  const { s, mp } = r
  for (const m of s.machines[2]) m.progress = 1
  run(s, 40)
  assert.ok(usedCapacity(s, 2) >= 3)
  mp.join(1, save(0), 'New')
  killBots(r)
  let used = usedCapacity(s, 2)
  run(s, 60, () => {
    const n = usedCapacity(s, 2)
    assert.ok(n <= Math.max(used, s.teams[2].capacity))
    used = n
  })
})
