// The "same battle" check (docs/updates/safe-updates.md, section 6): with every new switch off, the
// same starting seeds must give exactly the same kills, deaths and cash as the last release.
// `node test/samebattle.js` prints the numbers; `node test/samebattle.js --record` stores them in
// test/baselines/same-battle.json. Record before starting each phase, never to make a test pass.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { SIM } from '../src/config.js'
import { botBase } from '../src/sim/base.js'
import { MpDirector } from '../src/sim/mpdirector.js'
import { Sim } from '../src/sim/sim.js'
import { DONE, drive } from './battle.js'

const MINUTES = 4
const MAXED = { baseLevel: 3, clones: ['clone', 'boxer', 'tall', 'sumo', 'spearman', 'dwarf', 'medic'], machines: ['sumo', 'medic', 'dwarf'], cauldron: true, brews: -1, training: { sumo: 3, medic: 1 } }
const DAY = Date.UTC(2026, 11, 26, 12) // a fixed server day for the daily quests

// Kills, deaths (death events per team) and cash per team after a battle.
function run(s, steps, each) {
  const deaths = s.teams.map(() => 0)
  for (let i = 0; i < steps; i++) {
    each?.(s)
    s.step(SIM.step)
    for (let e = 0; e < s.eventCount; e++) if (s.events[e].type === 'death') deaths[s.events[e].a.team]++
    s.eventCount = 0
    s.privs.length = 0
  }
  return s.teams.map((t, i) => ({ kills: t.kills, deaths: deaths[i], cash: Math.round(t.cash) }))
}

export function sameBattles() {
  const steps = 60 * 60 * MINUTES
  const out = {}
  // Single player against four rivals, driven by the scripted player.
  for (const seed of [31, 37]) out[`solo-camp-${seed}`] = run(new Sim({ seed, save: DONE }), steps, drive)
  {
    const s = new Sim({ seed: 41, save: { ...DONE, ...MAXED } })
    for (let i = 1; i < 5; i++) botBase(s, i, 9)
    out['solo-fortress-41'] = run(s, steps, drive)
  }
  // A server room: bots on four seats and one player who stands still at home with a full Fortress.
  for (const seed of [43, 47]) {
    const s = new Sim({ seed })
    const mp = new MpDirector(s)
    mp.now = () => DAY
    s.eventCount = 0
    mp.join(1, { ...DONE, ...MAXED, cash: 5000, kills: 120, goal: 4, goalKills: 2 }, 'Tester')
    mp.seats[1].member = true
    out[`room-${seed}`] = run(s, steps)
  }
  return out
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = sameBattles()
  console.log(JSON.stringify(result))
  if (process.argv.includes('--record')) {
    writeFileSync(new URL('./baselines/same-battle.json', import.meta.url), `${JSON.stringify(result, null, 1)}\n`)
    console.log('recorded test/baselines/same-battle.json')
  }
}
