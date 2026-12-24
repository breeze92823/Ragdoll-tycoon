// What analytics is told about a player's progress, read off the real simulation.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BASE_LEVELS, CLONE_TYPES, ECONOMY } from '../src/config.js'
import { buyClone, evolve } from '../src/sim/base.js'
import { Sim } from '../src/sim/sim.js'
import { Tracker } from '../src/tracker.js'
import { DONE, drive } from './battle.js'

const DT = 1 / 60
function setup(save) {
  const s = new Sim({ seed: 3, save })
  const log = []
  const out = { progress: (...a) => log.push(a.join(' ')), cash: (...a) => a[1] > 0 && log.push(['cash', ...a].join(' ')), design: (...a) => log.push(['design', ...a].join(' ')) }
  const t = new Tracker(s, out)
  const run = (seconds, play) => {
    for (let i = 0; i < seconds * 60; i++) {
      play?.(s)
      s.update(DT)
      t.update(DT)
      s.eventCount = 0
    }
  }
  return { s, t, log, run }
}
const steps = (log) => log.filter((l) => l.includes('Onboarding'))

test('a new player: every first step starts and completes once, in order', () => {
  const { log, run, s } = setup()
  run(240, drive)
  assert.ok(s.director.tutorialDone)
  const names = ['01_pad', '02_build', '03_first_clone', '04_fight', '05_cauldron', '06_boxer', '07_evolve', '08_second_clone']
  assert.deepEqual(steps(log).filter((l) => l.startsWith('Complete')), names.map((n) => `Complete Onboarding ${n}`))
  assert.equal(new Set(steps(log)).size, steps(log).length)
  assert.ok(log.includes('Complete Base 1_Outpost') && log.includes('Start Base 2_Fort') && log.includes('Start Goals 1_10_kills'))
})

test('a loaded save is not reported as played', () => {
  const { s, t, log, run } = setup()
  run(2)
  s.load(5, { ...DONE, cash: 9000, goal: 3, baseLevel: 3, clones: ['clone', 'boxer', 'tall', 'medic'], machines: ['clone', 'boxer', 'tall'], cauldron: true })
  t.rebase()
  run(2)
  assert.deepEqual(log.filter((l) => l.startsWith('Complete') || l.startsWith('cash')), [])
  assert.ok(log.includes('Start Goals 4_100_kills'))
})

test('purchases are reported once with their price, and bots are never counted', () => {
  const { s, log, run } = setup({ ...DONE, cash: 100000, baseLevel: 1, clones: ['clone', 'boxer'], machines: ['clone', 'boxer'], cauldron: true })
  run(2)
  evolve(s, 1)
  buyClone(s, 0, 'tall')
  evolve(s, 0)
  run(1)
  assert.deepEqual(log.filter((l) => l.startsWith('cash Sink')).sort(), [`cash Sink ${CLONE_TYPES.tall.price} clone tall`, `cash Sink ${BASE_LEVELS[2].cost} base 2_Fort`].sort())
  assert.equal(log.filter((l) => l.startsWith('Complete Base')).length, 1)
})

test('earned cash adds up to what the player got, in few events', () => {
  const { s, t, log, run } = setup(DONE)
  // Nothing is spent: only goals and kills change the balance.
  run(600, (s) => s.director.stage === 'goals' ? drive(s) : Object.assign(s.teams[0], { cauldron: true, level: 1, owned: 3 }) && (s.machines[0][1].type = 'boxer'))
  t.flush()
  const earned = log.filter((l) => l.startsWith('cash Source')).reduce((n, l) => n + Number(l.split(' ')[2]), 0)
  assert.ok(earned > ECONOMY.heroKill)
  assert.equal(earned, s.teams[0].cash)
  assert.ok(log.length < 80, `${log.length} events in ten minutes`)
  assert.ok(log.some((l) => l.startsWith('design Combat:Kills')))
})
