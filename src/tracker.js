// Turns the battle into analytics: which first steps, goals and base levels the player gets
// through, and what they earn and spend. Reads the simulation only, solo and in rooms alike, and
// only this player's side of it. `out` is analytics.js (or a recorder in the tests).
import { BASE_LEVELS, CLONE_TYPES, GOALS, TRAINING } from './config.js'
import { MAX_LEVEL, TYPE_KEYS } from './sim/base.js'

// Numbered, because funnels sort nothing. Rooms skip the opening fight. The two names without a
// report ('04_won', '99_done') only mark that the step before them is over.
const STEPS = { pad: '01_pad', build: '02_build', clone: '03_first_clone', fight: '04_fight', celebrate: '04_won', cauldron: '05_cauldron', machine: '06_boxer', boxer: '06_boxer', evolve: '07_evolve', second: '08_second_clone' }
const QUIET = new Set(['04_won', '99_done'])
const FLUSH = 120 // s between totals: GameAnalytics allows 500 events per player and day
const SETTLE = 1.5 // s after a save was loaded: what changes then was not played

export class Tracker {
  constructor(sim, out) {
    this.sim = sim
    this.out = out
    this.once = new Set()
    this.earned = {}
    this.counts = {}
    this.flushT = FLUSH
    this.rebase()
  }

  // Another save or another battle is being loaded: look again before comparing.
  rebase() {
    this.settle = SETTLE
    this.was = null
  }

  // Once per frame, before the events are drawn and cleared.
  update(dt) {
    this.readEvents()
    const now = this.read()
    if (this.settle > 0) {
      if ((this.settle -= dt) > 0) return
      this.was = now
      this.begin(now)
    } else this.compare(this.was, now)
    this.was = now
    if ((this.flushT -= dt) <= 0) this.flush()
  }

  read() {
    const { sim } = this
    const t = sim.teams[0]
    const d = sim.director
    return { step: STEPS[d.stage] ?? '99_done', goal: d.goal, level: t.level, owned: t.owned, training: [...t.training] }
  }

  readEvents() {
    const { sim } = this
    for (let i = 0; i < sim.eventCount; i++) {
      const e = sim.events[i]
      if (e.type === 'cash') {
        this.earn(e.flag ? 'kill' : 'clone_kill', e.v)
        this.count(e.flag ? 'Combat:Kills' : 'Combat:CloneKills')
      } else if (e.type === 'goal') this.earn('goal', e.v)
      else if (e.type === 'bonus') this.earn(e.text, e.v) // bounty, golden
      else if (e.type === 'chest') this.earn('daily_chest', e.v)
      else if (e.type === 'quest') {
        this.earn('daily_quest', e.v)
        this.count(`Daily:Quest:${e.text}`)
      } else if (e.type === 'death' && e.a === sim.player) this.count('Combat:Deaths')
    }
  }

  begin({ step, goal, level }) {
    // No save starts at the building: a quick player stepped on the pad in the meantime.
    if (step === '02_build') {
      this.report('Start', 'Onboarding', '01_pad')
      this.report('Complete', 'Onboarding', '01_pad')
    }
    if (!QUIET.has(step)) this.report('Start', 'Onboarding', step)
    if (step === '99_done') this.report('Start', 'Goals', goalName(goal))
    this.report('Start', 'Base', levelName(level + 1))
  }

  compare(a, b) {
    if (a.step !== b.step) {
      if (b.step > a.step && !QUIET.has(a.step)) this.report('Complete', 'Onboarding', a.step)
      if (!QUIET.has(b.step)) this.report('Start', 'Onboarding', b.step)
      if (b.step === '99_done') this.report('Start', 'Goals', goalName(b.goal))
    }
    for (let g = a.goal; g < b.goal; g++) {
      this.report('Complete', 'Goals', goalName(g))
      this.report('Start', 'Goals', goalName(g + 1))
    }
    for (let l = a.level + 1; l <= b.level; l++) {
      this.report('Complete', 'Base', levelName(l))
      this.report('Start', 'Base', levelName(l + 1))
      this.out.cash('Sink', BASE_LEVELS[l].cost, 'base', levelName(l))
    }
    const bought = b.owned & ~a.owned
    if (bought) TYPE_KEYS.forEach((k, i) => bought & (1 << i) && this.out.cash('Sink', CLONE_TYPES[k].price, 'clone', k))
    TYPE_KEYS.forEach((k, i) => {
      for (let l = a.training[i]; l < b.training[i]; l++) this.out.cash('Sink', TRAINING.prices[l], 'training', k)
    })
  }

  // Each step once per page, so a restart or a new account does not count twice.
  report(status, group, step) {
    const key = `${status}:${group}:${step}`
    if (!step || this.once.has(key)) return
    this.once.add(key)
    this.out.progress(status, group, step)
  }

  earn(from, amount) {
    this.earned[from] = (this.earned[from] ?? 0) + amount
  }
  count(id, n = 1) {
    this.counts[id] = (this.counts[id] ?? 0) + n
  }

  // The totals since the last time. Also when the page is left.
  flush() {
    this.flushT = FLUSH
    for (const [from, amount] of Object.entries(this.earned)) this.out.cash('Source', amount, 'earned', from)
    for (const [id, n] of Object.entries(this.counts)) this.out.design(id, n)
    this.earned = {}
    this.counts = {}
  }
}

const goalName = (g) => (GOALS[g] ? `${g + 1}_${GOALS[g].n}_${GOALS[g].kind}` : '') // after the last one the goals repeat: counted once
const levelName = (l) => (l <= MAX_LEVEL ? `${l}_${BASE_LEVELS[l].name}` : '')
