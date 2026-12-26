// Ragdoll physics without a renderer: nothing may stretch, sink, explode or keep shaking.
import test from 'node:test'
import assert from 'node:assert/strict'
import { RAGDOLL, SIM, WORLD } from '../src/config.js'
import { makeRng } from '../src/core/math.js'
import { Sim } from '../src/sim/sim.js'
import { BASES, localV, worldX, worldZ } from '../src/sim/layout.js'
import { CH, CHANNELS, forwardKinematics, PARTS, STRIDE } from '../src/view/characters.js'
import { Ragdolls } from '../src/view/ragdolls.js'

const N = PARTS * STRIDE
await Ragdolls.load()
const setup = () => {
  Math.random = makeRng(1) // the spin of a thrown body: the same throws on every run
  const sim = new Sim({ seed: 2, save: { tutorialDone: true } })
  sim.ai.populate = () => {}
  const rag = new Ragdolls(sim, 8)
  const pose = new Float32Array(CHANNELS)
  pose[CH.SCALE] = 1
  const parts = new Float32Array(N)
  const drop = (x, z, dx, dz, power, team = -1, near = true) => {
    forwardKinematics(pose, x, 0, z, 0, parts, 0)
    return rag.add({ look: 5, team, weapon: 'club', x, z, vx: dx * 5, vz: dz * 5 }, parts, 0, dx, dz, power, near)
  }
  return { sim, rag, drop }
}
const lowest = (c) => {
  let y = 9
  for (let p = 1; p < N; p += STRIDE) y = Math.min(y, c.now[p])
  return y
}
const speed = (c) => Math.max(...c.doll.bodies.map((b) => Math.hypot(...Object.values(b.linvel()))))

test('bodies thrown at full power stay whole, stay above ground and come to rest', () => {
  const { rag, drop } = setup()
  const cs = Array.from({ length: 8 }, (_, i) => drop(Math.cos(i) * 2, Math.sin(i) * 2, Math.cos(i * 0.8), Math.sin(i * 0.8), 14))
  for (let i = 0; i < 60 * 5; i++) {
    rag.update(1 / 60)
    assert.ok(rag.worstStretch() < 1.45, `stretched to ${rag.worstStretch()}`)
    for (const c of cs) assert.ok(lowest(c) > 0.05)
  }
  for (const c of cs) assert.ok(speed(c) < 0.25, `still moving at ${speed(c)}`)
})

test('a body thrown at a fence or the closed gate stays on its side', () => {
  const { rag, drop } = setup()
  const b = BASES[0]
  rag.sim.gates[0].want = false
  const c = drop(worldX(b, 0, WORLD.halfD - 2.5), worldZ(b, 0, WORLD.halfD - 2.5), b.fx, b.fz, 9)
  const d = drop(worldX(b, 6, WORLD.halfD - 2.5), worldZ(b, 6, WORLD.halfD - 2.5), b.fx, b.fz, 6)
  for (let i = 0; i < 60 * 4; i++) rag.update(1 / 60)
  assert.ok(localV(b, c.now[0], c.now[2]) < WORLD.halfD + 0.2)
  assert.ok(localV(b, d.now[0], d.now[2]) < WORLD.halfD + 0.2)
})

test('settled bodies react to being walked into, and to swings and kicks', () => {
  const { sim, rag, drop } = setup()
  const c = drop(0, 0, 0, 1, 3)
  for (let i = 0; i < 60 * 3; i++) rag.update(1 / 60)
  let x = c.now[0]
  const z = c.now[2]
  const p = sim.player
  for (let i = 0; i < 90; i++) {
    p.x = x - 2.5 + i * 0.05
    p.z = z
    rag.update(1 / 60)
  }
  assert.ok(c.now[0] - x > 0.3, `walked into: moved ${c.now[0] - x}`)
  p.x = 60
  x = c.now[0]
  rag.impulse(c.now[0] - 0.8, c.now[2], 1.7, 1, 0, 9)
  for (let i = 0; i < 60; i++) rag.update(1 / 60)
  assert.ok(c.now[0] - x > 1, 'kicked away')
  assert.ok(rag.worstStretch() < 1.45)
})

test('bodies fade out and are recycled; the pool never grows', () => {
  const { rag, drop } = setup()
  for (let k = 0; k < 60; k++) {
    drop(Math.sin(k) * 5, Math.cos(k) * 5, 1, 0, 8, -1, k % 3 > 0)
    for (let i = 0; i < 12; i++) rag.update(1 / 60)
    assert.ok(rag.corpses.filter((c) => c.active).length <= RAGDOLL.maxCorpses)
    assert.ok(rag.dolls.filter((d) => d.owner).length <= 8)
  }
  const bodies = rag.world.bodies.len()
  for (let i = 0; i < 60 * (RAGDOLL.life + 2); i++) rag.update(1 / 60)
  assert.equal(rag.corpses.filter((c) => c.active).length, 0)
  assert.equal(rag.world.bodies.len(), bodies)
  assert.equal(SIM.maxFighters, rag.live.length)
})

test('crowds, walls, swings and kicks never pull a body apart', () => {
  const { sim, rag, drop } = setup()
  const rnd = makeRng(5)
  const b = BASES[0]
  const walkers = Array.from({ length: 10 }, () => sim.spawn('brawler', -1, 0, 0, 0))
  let worst = 0
  let jump = 0
  for (let i = 0; i < 60 * 60; i++) {
    // Fight in the gate corner: fences, posts and a crowd on every side.
    const cu = 3 + Math.sin(i / 200) * 5
    if (i % 25 === 0) {
      const a = rnd() * 6.28
      drop(worldX(b, cu + rnd() * 2, WORLD.halfD - 1), worldZ(b, cu + rnd() * 2, WORLD.halfD - 1), Math.sin(a), Math.cos(a), 4 + rnd() * 12)
    }
    walkers.forEach((w, k) => {
      const a = i / (20 + k * 3) + k
      w.x = worldX(b, cu + Math.sin(a) * 2.5, WORLD.halfD - 1.6 + Math.cos(a * 1.3) * 1.2)
      w.z = worldZ(b, cu + Math.sin(a) * 2.5, WORLD.halfD - 1.6 + Math.cos(a * 1.3) * 1.2)
    })
    if (i % 9 === 0) {
      const a = rnd() * 6.28
      rag.impulse(worldX(b, cu, WORLD.halfD - 1), worldZ(b, cu, WORLD.halfD - 1), 2, Math.sin(a), Math.cos(a), i % 4 ? 5.5 : 9)
    }
    const before = rag.corpses.map((c) => (c.doll ? [c.now[0], c.now[1], c.now[2], c.t] : null))
    rag.update(1 / 60)
    worst = Math.max(worst, rag.worstStretch())
    rag.corpses.forEach((c, k) => {
      if (c.doll && before[k] && c.t > before[k][3]) jump = Math.max(jump, Math.hypot(c.now[0] - before[k][0], c.now[1] - before[k][1], c.now[2] - before[k][2]))
    })
  }
  assert.ok(worst < 1.2, `worst stretch ${worst.toFixed(2)}`)
  assert.ok(jump < 0.5, `teleported ${jump.toFixed(2)} m in one tick`)
})
