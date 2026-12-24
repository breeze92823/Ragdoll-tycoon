// The Newcomer Shield of server rooms. Run: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { LIFE, NEWCOMER, SHIELD, SIM, WORLD } from '../src/config.js'
import { Sim } from '../src/sim/sim.js'
import { MpDirector } from '../src/sim/mpdirector.js'
import { BASES, worldX, worldZ } from '../src/sim/layout.js'
import { decodeSnapshot, encodeSnapshot } from '../src/sim/protocol.js'

const at = (f, team, u, v) => {
  f.x = f.px = worldX(BASES[team], u, v)
  f.z = f.pz = worldZ(BASES[team], u, v)
  f.vx = f.vz = f.kx = f.kz = 0
}
// A room with one player on seat 0. Rivals and Brawlers are out of the way unless asked for.
const room = (save = null, before) => {
  const s = new Sim({ seed: 7 })
  const mp = new MpDirector(s)
  s.ai.populate = () => {}
  for (let i = 1; i < 5; i++) {
    for (const m of s.machines[i]) m.hold = true
    s.fighters[s.teams[i].hero].state = LIFE.DEAD
    s.fighters[s.teams[i].hero].respawnT = 1e9
  }
  before?.(s)
  const h = mp.join(0, save, 'Ann')
  return { s, mp, h, seat: mp.seats[0], gate: s.gates[0] }
}
const ended = []
const run = (s, secs, each) => {
  for (let i = 0; i < secs / SIM.step; i++) {
    s.step(SIM.step)
    each?.()
    for (const [, e] of s.privs) if (e.type === 'shield') ended.push(e.text)
    s.eventCount = s.privs.length = 0
  }
}
const strike = (s, a, t) => s.damage(a, t, 500, 1, 0, 0, true)
const foeAt = (s, u, v) => {
  const f = s.spawn('brawler', -1, 0, 0, 0)
  at(f, 0, u, v)
  return f
}
const still = (s) => (s.ai.update = () => {})

test('without a clone a player is safe at home, for as long as it takes', () => {
  const { s, h } = room()
  still(s)
  run(s, 30)
  const hp = h.hp
  strike(s, foeAt(s, 0, 0), h)
  assert.equal(h.hp, hp)
  assert.equal(h.state, LIFE.HEALTHY)
  assert.equal(h.shield, SHIELD.WAITING)
})

test('the gate shuts at once and opens for the first clone; the grace then runs out', () => {
  ended.length = 0
  const { s, h, gate } = room({ tutorialDone: true, cash: 5 })
  run(s, 1)
  assert.ok(gate.solid && !gate.want)
  for (let i = 0; i < 1200 && !s.cloneCount(0); i++) run(s, SIM.step)
  run(s, SIM.step * 2)
  assert.ok(gate.want, 'opened')
  assert.equal(h.shield, SHIELD.GRACE)
  still(s)
  run(s, NEWCOMER.grace - 0.5)
  strike(s, foeAt(s, 0, 0), h)
  assert.equal(h.state, LIFE.HEALTHY)
  run(s, 2)
  assert.equal(h.shield, SHIELD.NONE)
  assert.deepEqual(ended, ['over'])
  strike(s, foeAt(s, 0, 0), h)
  assert.ok(h.hp <= 0)
})

test('nobody is locked in: the gate waits until outsiders have left', () => {
  let foe
  const { s, gate } = room(null, (s) => (foe = foeAt(s, 4, 0)))
  still(s)
  run(s, 2)
  assert.ok(gate.want && !gate.solid)
  at(foe, 0, 0, WORLD.halfD + 8)
  run(s, 1.5)
  assert.ok(gate.latched && gate.solid)
})

test('a gate the player opened stays open', () => {
  const { s, h, gate } = room()
  still(s)
  run(s, 1.5)
  at(h, 0, 0, WORLD.halfD - 2)
  assert.ok(s.useGate(h))
  run(s, 3)
  assert.ok(gate.want && !gate.solid)
  assert.equal(h.shield, SHIELD.WAITING)
})

test('leaving the base ends the shield for good', () => {
  ended.length = 0
  const { s, h } = room()
  still(s)
  run(s, 4)
  at(h, 0, 0, WORLD.halfD + 4)
  run(s, NEWCOMER.hold + 0.1)
  assert.deepEqual(ended, ['left'])
  at(h, 0, 0, 0)
  run(s, 1)
  assert.equal(h.shield, SHIELD.NONE)
  strike(s, foeAt(s, 0, 1), h)
  assert.ok(h.hp <= 0)
})

test('attacking someone ends it at once; swinging at the air does not', () => {
  ended.length = 0
  const { s, h } = room()
  still(s)
  run(s, 1)
  h.intent.attack = true
  run(s, 1)
  assert.equal(h.shield, SHIELD.WAITING)
  const foe = foeAt(s, 0, 0)
  at(h, 0, 0, -1.4)
  h.intent.attack = h.intent.useFace = true
  h.intent.faceYaw = BASES[0].yaw
  run(s, 1)
  assert.ok(foe.hp < foe.maxHp, 'the hit landed')
  assert.deepEqual(ended, ['attack'])
  strike(s, foe, h)
  assert.ok(h.hp <= 0, 'and can be answered')
})

test('kicking a downed enemy ends it too', () => {
  const { s, h } = room()
  still(s)
  run(s, 1)
  const foe = foeAt(s, 0, 0)
  s.down(foe, h)
  at(h, 0, 0, -1.2)
  h.intent.kick = true
  run(s, 0.5)
  assert.equal(h.shield, SHIELD.NONE)
})

test('once per join: dying clones or a respawn do not bring it back, and bots never have it', () => {
  const { s, mp, h } = room({ tutorialDone: true })
  for (let i = 0; i < 1200 && h.shield; i++) run(s, SIM.step * 2)
  still(s)
  for (const f of s.fighters) if (f.kind === 'clone' && f.team === 0) f.active = false
  for (const m of s.machines[0]) m.hold = true
  s.respawn(h)
  run(s, 1)
  assert.equal(h.shield, SHIELD.NONE)
  mp.join(0, null, 'Bo')
  assert.equal(h.shield, SHIELD.WAITING)
  mp.bot(0)
  run(s, 0.1)
  assert.equal(h.shield, SHIELD.NONE)
})

test('Brawlers inside the base leave a shielded player alone', () => {
  let foe
  const { s, h } = room(null, (s) => (foe = foeAt(s, 0, 0)))
  run(s, 8, () => assert.notEqual(foe.ai.target, h.id))
})

test('every client sees who is shielded', () => {
  const { s, h } = room()
  run(s, 0.1)
  for (const seat of [0, 2]) {
    const f = decodeSnapshot(encodeSnapshot(s, []), seat).fighters.find((q) => q?.uid === h.uid)
    assert.equal(f.shield, SHIELD.WAITING)
    assert.equal(f.state, LIFE.HEALTHY)
  }
})
