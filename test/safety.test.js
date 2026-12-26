// The safe-update checks that run in Node (docs/updates/safe-updates.md, section 6): same battle,
// sample saves, there and back, damaged saves, the version check and the switches.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { MpDirector } from '../src/sim/mpdirector.js'
import { Sim } from '../src/sim/sim.js'
import { SWITCHES, feature, isOn, readSwitches, setFeatureErrorReporter, setSwitches, switches, switchesRev } from '../src/sim/switches.js'
import { GAME_VERSION, refuseVersion } from '../src/sim/version.js'
import { fingerprint } from './fingerprint.js'
import { importPrevious, PREVIOUS, previousRules } from './previous.js'
import { sameBattles } from './samebattle.js'

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const SAMPLES = readdirSync(new URL('./saves/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => json(`./saves/${f}`))

// A seat in a server room, as BattleRoom puts a stored save on it.
function roomLoad(rules, sample, save) {
  const s = new rules.Sim({ seed: sample.seed })
  const mp = new rules.MpDirector(s)
  mp.now = () => sample.day
  mp.join(1, save, 'Tester')
  return mp.serialize(1)
}
// What BattleRoom stores: `$set` of the progress, so fields a build does not know stay in the document.
const store = (doc, progress) => {
  const { v, ...rest } = progress
  return { ...doc, ...rest }
}
const CURRENT = { Sim, MpDirector }

test('same battle: with every switch off the same seeds give the same kills, deaths and cash', () => {
  assert.deepEqual(sameBattles(), json('./baselines/same-battle.json'))
})

test('sample saves of every stage and past release load with the same cash, clones, training and goal', () => {
  assert.ok(SAMPLES.length >= 1)
  for (const sample of SAMPLES) {
    for (const [name, { save, room, solo }] of Object.entries(sample.samples)) {
      assert.deepEqual(roomLoad(CURRENT, sample, save), room, `${sample.release} ${name} in a room`)
      const { daily, ...offline } = new Sim({ seed: sample.seed, save }).director.serialize()
      assert.deepEqual(offline, solo, `${sample.release} ${name} offline`)
    }
  }
})

test('there and back: new build, previous release, new build again loses nothing', async (t) => {
  const { dir, missing } = previousRules()
  if (missing) return t.skip(missing)
  const previous = { Sim: (await importPrevious(dir, 'src/sim/sim.js')).Sim, MpDirector: (await importPrevious(dir, 'src/sim/mpdirector.js')).MpDirector }
  for (const sample of SAMPLES) {
    for (const [name, { save }] of Object.entries(sample.samples)) {
      const label = `${sample.release} ${name} via ${PREVIOUS.release}`
      // A field from a later update the previous build has never heard of.
      let doc = { ...save, futureField: { kept: true } }
      const first = roomLoad(CURRENT, sample, doc)
      doc = store(doc, first)
      doc = store(doc, roomLoad(previous, sample, doc))
      const again = roomLoad(CURRENT, sample, doc)
      assert.deepEqual(again, first, label)
      assert.deepEqual(doc.futureField, { kept: true }, `${label}: unknown fields stay`)
    }
  }
})

test('damaged saves: wrong or missing fields never stop a player from joining', () => {
  const sample = SAMPLES[0]
  const good = sample.samples['fortress-everything'].save
  const damaged = [
    {},
    { tutorialDone: true },
    { ...good, cash: 'lots', kills: -5, goal: NaN, goalKills: Infinity, weapon: 'greatsword' },
    { ...good, baseLevel: 99, clones: 'all', machines: { a: 1 }, training: null, brews: 'x', cauldron: 'yes' },
    { ...good, baseLevel: -3, clones: [null, 7, 'archer', 'medic'], machines: ['archer', 5], training: { medic: 'ten', sumo: 1e9, archer: 3 } },
    { ...good, daily: 'today' },
    { ...good, daily: { day: 'x', quests: [null, { id: 5 }], chest: -1, chestDay: {} } },
    { ...good, weapons: { owned: ['greatsword'] }, castle: { level: 2 }, extraClones: ['archer'], goals2: 'x' },
    { ...good, __proto__: { tutorialDone: false } },
  ]
  for (const [n, save] of damaged.entries()) {
    const out = roomLoad(CURRENT, sample, save)
    for (const k of ['cash', 'kills', 'goal', 'goalKills', 'baseLevel']) assert.ok(Number.isFinite(out[k]) && out[k] >= 0, `case ${n}: ${k} = ${out[k]}`)
    const s = new Sim({ seed: 3, save })
    for (let i = 0; i < 60; i++) s.step(1 / 60)
    assert.ok(Number.isFinite(s.director.serialize().cash), `case ${n} offline`)
  }
})

test('version check: only the same build joins; pages from before it only outside production', () => {
  assert.ok(Number.isInteger(GAME_VERSION) && GAME_VERSION >= 1)
  assert.equal(refuseVersion(GAME_VERSION, true), false)
  assert.equal(refuseVersion(GAME_VERSION, false), false)
  for (const v of [GAME_VERSION - 1, GAME_VERSION + 1, String(GAME_VERSION), 0, 'x', {}]) {
    assert.equal(refuseVersion(v, true), true, `${JSON.stringify(v)} in production`)
    assert.equal(refuseVersion(v, false), true, `${JSON.stringify(v)} locally`)
  }
  assert.equal(refuseVersion(undefined, true), true, 'a page from before 0B, in production')
  assert.equal(refuseVersion(undefined, false), false, 'local tools and tests without a number')
})

test('the version goes up whenever the shared rules change', () => {
  const recorded = json('./baselines/shared-rules.json')
  if (fingerprint() === recorded.sha256) assert.equal(GAME_VERSION, recorded.version, 'same rules, same version')
  else assert.ok(GAME_VERSION > recorded.version, `src/sim, config.js or core/math.js changed: raise GAME_VERSION (now ${GAME_VERSION}) in src/sim/version.js, then run node test/fingerprint.js --record`)
})

test('switches: off by default, only known names, only true turns one on', () => {
  for (const name of Object.keys(SWITCHES)) assert.equal(isOn(name), false, `${name} starts off`)
  SWITCHES.testFeature = 'test only'
  try {
    assert.deepEqual(readSwitches(null), { testFeature: false })
    assert.deepEqual(readSwitches({ testFeature: 'true', other: true }), { testFeature: false })
    assert.deepEqual(readSwitches({ testFeature: true }), { testFeature: true })
    const rev = switchesRev()
    assert.equal(setSwitches({ testFeature: true, unknown: true }), true)
    assert.equal(isOn('testFeature'), true)
    assert.equal(isOn('unknown'), false)
    assert.equal(switchesRev(), rev + 1)
    assert.equal(setSwitches({ testFeature: true }), false, 'no change, no new revision')
    assert.equal(switchesRev(), rev + 1)
    setSwitches({})
    assert.equal(isOn('testFeature'), false)
  } finally {
    delete SWITCHES.testFeature
    setSwitches(null)
  }
  assert.deepEqual(switches, Object.fromEntries(Object.keys(SWITCHES).map((k) => [k, false])))
})

test('a feature runs only while switched on, and one that fails is skipped and reported once', () => {
  const reports = []
  setFeatureErrorReporter((name, err) => reports.push([name, err.message]))
  SWITCHES.testFeature = 'test only'
  try {
    assert.equal(feature('testFeature', () => 'ran', 'skipped'), 'skipped', 'off')
    setSwitches({ testFeature: true })
    assert.equal(feature('testFeature', () => 'ran', 'skipped'), 'ran')
    const boom = () => {
      throw new Error('boom')
    }
    assert.equal(feature('testFeature', boom, 'skipped'), 'skipped')
    assert.equal(feature('testFeature', boom, 'skipped'), 'skipped')
    assert.deepEqual(reports, [['testFeature', 'boom']])
    setFeatureErrorReporter(() => {
      throw new Error('reporter down')
    })
    assert.equal(feature('otherFeature', boom, 1), 1, 'unknown switch: off')
  } finally {
    delete SWITCHES.testFeature
    setSwitches(null)
    setFeatureErrorReporter((name, err) => console.warn(name, err))
  }
})
