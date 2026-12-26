// The DOM HUD. Every element owns a fixed screen zone (see hud.css), so nothing can overlap.
import './hud.css'
import * as bloxity from '../bloxity.js'
import { LIFE, LIVES, NEWCOMER, SHIELD, TEAMS, WEAPONS } from '../config.js'
import { nextUnlock } from '../sim/base.js'

const SVG = {
  skull: '<svg viewBox="0 0 32 32"><path d="M16 3C8 3 4 8 4 14c0 4 2 6 4 8v4c0 2 1 3 3 3h10c2 0 3-1 3-3v-4c2-2 4-4 4-8 0-6-4-11-12-11z" fill="#fff" stroke="#15151f" stroke-width="2"/><circle cx="11" cy="15" r="3.4" fill="#15151f"/><circle cx="21" cy="15" r="3.4" fill="#15151f"/><path d="M16 19l-2 3h4zM13 25v3M16 25v3M19 25v3" stroke="#15151f" stroke-width="1.6"/></svg>',
  swords: '<svg viewBox="0 0 24 24"><path d="M4 3l11 12M20 3L9 15M6 14l5 5M18 14l-5 5M7 17l-3 4M17 17l3 4" stroke="#dfe6f3" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.7-1L15 3.500h-4L10.600 6a7 7 0 0 0-1.700 1l-2.400-1-2 3.400L6.500 11a7.600 7.600 0 0 0 0 2l-2 1.600 2 3.400 2.400-1a7 7 0 0 0 1.700 1l.400 2.500h4l.400-2.500a7 7 0 0 0 1.700-1l2.400 1 2-3.400zM13 15a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg>',
  longsword: '<svg viewBox="0 0 64 64"><path d="M54 6 26 34l4 4L58 10V6z" fill="#e8eef8" stroke="#1b1f2c" stroke-width="2.500"/><path d="M18 30l16 16-4 3-15-15z" fill="#e0ab35" stroke="#1b1f2c" stroke-width="2.500"/><path d="M22 40 9 53" stroke="#6b4a35" stroke-width="7" stroke-linecap="round"/></svg>',
  katana: '<svg viewBox="0 0 64 64"><path d="M58 5C50 18 40 29 25 41l-4-4C35 27 47 17 58 5z" fill="#f4f7ff" stroke="#1b1f2c" stroke-width="2.500"/><path d="M16 33l14 14" stroke="#e23b6d" stroke-width="6" stroke-linecap="round"/><path d="M21 43 7 57" stroke="#2b2f45" stroke-width="7" stroke-linecap="round"/></svg>',
  cash: '<svg viewBox="0 0 64 64"><rect x="5" y="16" width="54" height="32" rx="6" fill="#35c04a" stroke="#0d2b12" stroke-width="4"/><circle cx="32" cy="32" r="9" fill="#d6ffc4"/></svg>',
}
const $ = (tag, cls, parent, html = '') => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  e.innerHTML = html
  parent?.append(e)
  return e
}
// Long amounts are shortened, sooner on narrow screens.
const money = (v) => (v < (innerWidth < 560 ? 1e4 : 1e5) ? `$${v.toLocaleString('en-US')}` : v < 1e6 ? `$${(Math.floor(v / 100) / 10).toFixed(1)}K` : `$${(Math.floor(v / 1e4) / 100).toFixed(2)}M`)
const teamColor = (t) => (t < 0 ? '#ff7a72' : t === 0 ? '#7dff8d' : (TEAMS[t] ?? TEAMS[1]).color)
const PRAISE = [[25, 'UNSTOPPABLE!'], [18, 'AMAZING!'], [12, 'GREAT!'], [6, 'NICE!']]
const MULTI = { 3: 'TRIPLE KILL!', 5: 'MEGA KILL!' } // once each per chain; the rest stay small

export class Hud {
  constructor(settings, { onSetting, onReset, onOpen }) {
    const r = (this.root = $('div', 'hud', document.body))
    this.settings = settings
    this.callbacks = { onSetting, onReset, onOpen }
    this.cash = $('div', 'z cash', r, '<b>$0</b>')
    this.cashText = this.cash.firstChild
    this.objective = $('div', 'z objective', r, `<div class="o-text"></div><div class="o-bar"><i></i><span></span><em></em></div><div class="o-shield"></div><div class="o-next"><div><i></i><span></span></div><b></b></div>`)
    this.oText = this.objective.children[0]
    this.oBar = this.objective.children[1]
    this.oShield = this.objective.children[2]
    this.oNext = this.objective.children[3]
    this.nextBar = this.oNext.querySelector('i')
    this.nextText = this.oNext.querySelector('span')
    this.nextReady = this.oNext.querySelector('b')
    this.stats = $('div', 'z stats', r, `<div class="kills">${SVG.skull}<b>0</b></div><div class="clones">Clones: <b>0</b></div>`)
    this.killsText = this.stats.querySelector('.kills b')
    this.clonesText = this.stats.querySelector('.clones b')
    this.feed = $('div', 'z feed', r)
    this.combo = $('div', 'z combo', r, '<div class="c-row"><b>0</b><span>HITS</span></div><div class="c-word"></div><div class="c-bar"><i></i></div>')
    this.comboNum = this.combo.querySelector('b')
    this.comboWord = this.combo.children[1]
    this.comboBar = this.combo.querySelector('i')
    this.announceEl = $('div', 'z announce', r)
    this.callout = $('div', 'z callout', r)
    this.titleEl = $('div', 'z title', r, '<b></b>')
    this.prompt = $('div', 'z prompt', r, '<div class="p-key"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/></svg><b>E</b></div><div class="p-text"><small></small><span></span></div>')
    this.promptRing = this.prompt.querySelector('circle')
    this.status = $('div', 'z status', r, '<span></span><div><i></i></div>')
    this.bottom = $('div', 'z bottom', r, `<div class="slot"><div class="s-icon"></div><small></small></div><div class="health"><div class="h-bar"><u></u><i></i><span></span></div></div>`)
    this.slotIcon = this.bottom.querySelector('.s-icon')
    this.slotName = this.bottom.querySelector('small')
    this.hpBar = this.bottom.querySelector('i')
    this.hpLag = this.bottom.querySelector('u')
    this.hpText = this.bottom.querySelector('.h-bar span')
    this.healthEl = this.bottom.querySelector('.health')
    this.streak = $('div', 'z streak', r, '<b>x1</b><span>CASH</span>')
    this.vignette = $('div', 'vignette', r)
    this.gear = $('button', 'z gear', r, SVG.gear)
    this.gear.setAttribute('aria-label', 'Settings')
    this.gear.addEventListener('click', () => this.toggleSettings())
    this.debug = $('pre', 'debug', r)
    this.debug.hidden = true
    this.buildSettings()

    this.cache = {}
    this.queue = []
    this.announceT = 0
    this.calloutT = 0
    this.titleT = 0
    this.shownCash = 0
    this.lines = []
    this.combos = { n: 0, t: 0 }
    this.zones = []
    this.zoneT = 0
    bloxity.onReservedAreas((areas) => this.reserve(areas))
  }

  // Boxity draws its toolbar and chat over the top-left corner; keep every zone clear of them.
  reserve(areas) {
    this.reserved = areas
    let right = 0
    let bottom = 0
    let bar = 0
    for (const a of areas) {
      if (a.id === 'toolbar') {
        right = a.left + a.width
        bar = a.top + a.height
      }
      bottom = Math.max(bottom, a.top + a.height)
    }
    const s = document.documentElement.style
    s.setProperty('--res-w', `${Math.round(right)}px`)
    s.setProperty('--res-bar', `${Math.round(bar)}px`)
    s.setProperty('--res-h', `${Math.round(bottom)}px`)
  }

  set(key, value, fn) {
    if (this.cache[key] === value) return
    this.cache[key] = value
    fn(value)
  }

  // Shows every piece once behind the loading screen, so its first real use never stalls.
  async warm() {
    const root = this.root
    const next = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 110)))
    const keep = [this.combo, this.announceEl, this.callout, this.prompt, this.status, this.streak, this.vignette, this.oBar, this.oShield, this.oNext, this.titleEl].map((e) => [e, e.className])
    root.classList.add('started')
    this.oBar.children[2].innerHTML = SVG.katana + SVG.cash
    this.titleEl.firstChild.textContent = 'OUTPOST FORTRESS'
    this.titleEl.firstChild.className = 'slam-a'
    this.oShield.textContent = 'Protected until your first clone! 0123456789'
    this.nextText.textContent = 'Spearman Clone: $0,123 / $45,678'
    this.nextReady.textContent = '9 READY TO BUY'
    this.titleEl.classList.add('on')
    for (const cls of ['elim', 'finish', 'multi', 'gold']) {
      this.announceEl.className = `z announce on ${cls}`
      this.announceEl.innerHTML = '<b class="slam-a" data-text="DOWN FOR GOOD! ELIMINATED! x0123456789">DOWN FOR GOOD! ELIMINATED! x0123456789</b><span>Clone <em>+$0123456789</em></span>'
      for (const e of [this.combo, this.callout, this.prompt, this.status, this.streak, this.oBar, this.oShield, this.oNext]) e.classList.add('on')
      this.combo.classList.toggle('hot', cls !== 'elim')
      for (let t = -1; t < 5; t++) this.feedLine("Capt. Crumb's Clone", t, 'Brawler Blockbeard Lady Wobble', 4 - t)
      this.comboWord.textContent = 'NICE! GREAT!'
      this.comboNum.textContent = '0123456789'
      this.streak.firstChild.textContent = 'x1.25'
      for (const e of [this.cash, this.streak, this.combo.children[0]]) retrigger(e, 'bump')
      retrigger(this.callout, 'pop')
      this.callout.innerHTML = '<i>RIGHT ARM DISABLED!</i> Your clone eliminated <span style="color:#6dff74">+$35</span>'
      this.vignette.className = `vignette ${cls === 'elim' ? 'low' : 'out'}`
      await next()
    }
    for (const [e, c] of keep) e.className = c
    for (const l of this.lines.splice(0)) l.el.remove()
    this.comboWord.textContent = ''
    root.classList.toggle('started', !!this.cache.started)
    await this.warmMenu?.(next)
    this.cache.obar = this.cache.orew = this.cache.shield = this.cache.next = this.cache.ready = undefined
  }

  // --- Values ----------------------------------------------------------------------
  update(dt, sim, cashOnScreen, prompt, comboWindow) {
    const p = sim.player
    // Cash rolls up toward the money that has reached the player.
    const gap = cashOnScreen - this.shownCash
    if (gap) this.shownCash = Math.abs(gap) < 1 ? cashOnScreen : this.shownCash + gap * Math.min(1, dt * 11)
    this.set('cash', Math.round(this.shownCash), (v) => (this.cashText.textContent = money(v)))
    const o = sim.director.objective
    this.set('otext', o.text, (v) => {
      this.oText.textContent = v
      retrigger(this.oText, 'pop')
    })
    this.set('obar', o.max, (v) => this.oBar.classList.toggle('on', v > 0))
    if (o.max) {
      this.set('oval', `${o.value} / ${o.max}`, (v) => {
        this.oBar.children[1].textContent = v
        this.oBar.children[0].style.transform = `scaleX(${o.value / o.max})`
      })
      this.set('orew', o.reward, (v) => (this.oBar.children[2].innerHTML = SVG[v] ?? ''))
    }
    // Newcomer Shield: under the objective, so it can never cover another zone.
    this.shieldEnd = p.shield === SHIELD.GRACE ? (this.shieldEnd ?? sim.time + NEWCOMER.grace) : null // the server's clock
    this.set('shield', p.shield === SHIELD.WAITING ? 'Protected until your first clone!' : p.shield ? `Shield ends in ${Math.max(1, Math.ceil(this.shieldEnd - sim.time))}` : '', (v) => {
      this.oShield.classList.toggle('on', !!v)
      if (v) this.oShield.textContent = v
    })
    const t = sim.teams[0]
    this.updateNext(sim)
    const started = sim.director.stage !== 'pad' && sim.director.stage !== 'build'
    this.set('started', started, (v) => this.root.classList.toggle('started', v))
    this.set('kills', t.kills, (v) => (this.killsText.textContent = v))
    this.set('clones', sim.cloneCount(0), (v) => (this.clonesText.textContent = v))
    this.set('weapon', p.weapon, (v) => {
      this.slotIcon.innerHTML = SVG[v] ?? SVG.longsword
      this.slotName.textContent = WEAPONS[v].name
      retrigger(this.bottom.firstChild, 'pop')
    })

    const hp = p.state === LIFE.DEAD ? 0 : Math.max(0, p.hp / p.maxHp)
    this.set('hp', Math.ceil(hp * p.maxHp), (v) => {
      this.hpBar.style.transform = this.hpLag.style.transform = `scaleX(${hp})`
      this.hpText.textContent = v
    })
    this.set('life', p.state === LIFE.INJURED ? 'low' : p.state >= LIFE.DOWNED ? 'out' : '', (v) => {
      this.healthEl.className = `health ${v}`
      this.vignette.className = `vignette ${v}`
    })

    // Downed / dead message takes the prompt's zone, which is empty then.
    let msg = ''
    let k = 0
    if (p.state === LIFE.DOWNED) {
      const saving = p.reviver >= 0
      msg = saving ? 'A clone is reviving you!' : 'You are down! Your clones can revive you.'
      k = saving ? p.reviveP : p.downT / LIVES.downTime
      this.set('sgreen', saving, (v) => this.status.classList.toggle('good', v))
    } else if (p.state === LIFE.DEAD) {
      msg = `Respawning in ${Math.max(1, Math.ceil(p.respawnT))}...`
      k = p.respawnT / LIVES.respawnTime
      this.set('sgreen', false, () => this.status.classList.remove('good'))
    }
    this.set('smsg', msg, (v) => {
      this.status.classList.toggle('on', !!v)
      if (v) this.status.firstChild.textContent = v
    })
    if (msg) this.status.querySelector('i').style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`

    this.updatePrompt(sim, prompt)
    this.updateCombo(dt, comboWindow)
    this.updateQueue(dt)
    for (const l of this.lines) l.t -= dt
    while (this.lines.length && this.lines[0].t <= 0) this.lines.shift().el.remove()
    if ((this.zoneT -= dt) <= 0) this.measure()
  }

  // What to save up for, once the first steps are done.
  updateNext(sim) {
    const u = sim.director.stage === 'goals' ? nextUnlock(sim, 0) : null
    const cash = Math.round(this.shownCash) // in step with the counter above it
    this.set('next', u ? `${u.name}: ${money(Math.min(cash, u.price))} / ${money(u.price)}` : '', (v) => {
      this.oNext.classList.toggle('on', !!v)
      if (!v) return
      this.nextText.textContent = v
      this.nextBar.style.transform = `scaleX(${Math.min(1, cash / (u.price || 1))})`
    })
    this.set('ready', u?.ready ?? 0, (v) => {
      this.nextReady.textContent = v ? `${v} READY TO BUY` : ''
      this.nextReady.classList.toggle('on', v > 0)
    })
  }

  updatePrompt(sim, prompt) {
    const type = prompt.type
    const text = { revive: ['Your Clone', 'Hold to Revive'], kick: ['Downed enemy', 'Kick'], gateOpen: ['Base Gate', 'Open Gate'], gateClose: ['Base Gate', 'Close Gate'], evolve: ['Base Evolution', 'Evolve your base'], team: ['Clone Machine', 'Open Team'], chest: ['Daily Chest', 'Open'] }[type]
    this.set('prompt', type, () => {
      this.prompt.classList.toggle('on', !!text)
      const b = this.touchButton
      b?.classList.toggle('show', !!text)
      if (!text) return
      this.prompt.querySelector('small').textContent = text[0]
      this.prompt.querySelector('.p-text span').textContent = text[1]
      if (b) b.firstChild.textContent = { revive: 'HOLD: REVIVE', kick: 'KICK', gateOpen: 'OPEN GATE', gateClose: 'CLOSE GATE', evolve: 'EVOLVE', team: 'TEAM', chest: 'OPEN CHEST' }[type]
    })
    const f = type === 'revive' ? Math.round(sim.fighters[prompt.id].reviveP * 50) / 50 : 0
    this.set('pring', f, (v) => {
      this.promptRing.style.strokeDashoffset = String(119.4 * (1 - v))
      if (this.touchButton) this.touchButton.lastChild.style.transform = `scaleX(${v})`
    })
  }

  // --- Combo ---------------------------------------------------------------------------
  hit() {
    const c = this.combos
    c.n++
    c.t = 1
    this.set('combo', c.n, (v) => (this.comboNum.textContent = v))
    this.combo.children[0].children[1].textContent = c.n === 1 ? 'HIT' : 'HITS'
    const w = PRAISE.find(([n]) => c.n >= n)?.[1] ?? ''
    this.set('cword', w, (v) => (this.comboWord.textContent = v))
    this.combo.classList.toggle('hot', c.n >= 6)
    this.combo.classList.toggle('on', c.n >= 2)
    retrigger(this.combo.children[0], 'bump')
    return c.n
  }
  updateCombo(dt, window) {
    const c = this.combos
    if (c.t <= 0) return
    c.t -= dt / window
    this.comboBar.style.transform = `scaleX(${Math.max(0, c.t)})`
    if (c.t <= 0) {
      c.n = 0
      this.combo.classList.remove('on')
    }
  }

  // --- Announcements: one at a time, big moments first in line -------------------------------
  announce(text, cls = '', sub = '', time = 1.1, key = '') {
    // A newer message of the same kind replaces the waiting one.
    const same = key && this.queue.find((q) => q.key === key)
    if (same) Object.assign(same, { text, cls, sub, time })
    else if (this.queue.length < 3) this.queue.push({ text, cls, sub, time, key })
    if (key && this.current?.key === key) this.announceT = 0
  }
  kill(name, cash, n, finished) {
    const sub = `${name} <em>+$${cash}</em>`
    // A key of its own, so the next kill does not wipe a big one off the screen.
    if (MULTI[n]) this.announce(MULTI[n], 'multi', sub, 1.3, 'multi')
    else this.announce(finished ? 'DOWN FOR GOOD!' : 'ELIMINATED!', finished ? 'finish' : 'elim', sub, 0.95, 'kill')
    if (n === 2) this.call('Double kill!')
  }
  updateQueue(dt) {
    this.announceT -= dt
    if (this.announceT <= 0) {
      const q = (this.current = this.queue.shift())
      if (q) {
        this.announceT = q.time
        this.announceEl.className = `z announce on ${q.cls}`
        this.announceEl.innerHTML = `<b data-text="${q.text}">${q.text}</b>${q.sub ? `<span>${q.sub}</span>` : ''}`
        retrigger(this.announceEl.firstChild, 'slam')
      } else if (this.announceT > -9) {
        this.announceT = -10
        this.announceEl.classList.remove('on')
      }
    }
    if (this.titleT > 0 && (this.titleT -= dt) <= 0) this.titleEl.classList.remove('on')
    if (this.calloutT > 0 && (this.calloutT -= dt) <= 0) this.callout.classList.remove('on')
  }
  call(html, time = 1.6) {
    this.callout.innerHTML = html
    this.callout.classList.add('on')
    retrigger(this.callout, 'pop')
    this.calloutT = time
  }

  // The big one: a new base level.
  title(text, time = 2.6) {
    this.titleEl.firstChild.textContent = text
    this.titleEl.classList.add('on')
    retrigger(this.titleEl.firstChild, 'slam')
    this.titleT = time
  }
  cashBump() {
    retrigger(this.cash, 'bump')
  }
  setStreak(v) {
    this.streak.firstChild.textContent = `x${v}`
    this.streak.classList.toggle('on', v > 1)
    retrigger(this.streak, 'bump')
  }

  feedLine(a, teamA, b, teamB) {
    this.addLine(`<span style="color:${teamColor(teamA)}">${a}</span>${SVG.swords}<span style="color:${teamColor(teamB)}">${b}</span>`)
  }
  feedText(text, team) {
    this.addLine(`<span style="color:${teamColor(team)}">${text}</span>`)
  }
  addLine(html) {
    const l = $('div', 'line', this.feed, html)
    this.lines.push({ el: l, t: 5 })
    while (this.lines.length > 5) this.lines.shift().el.remove()
  }

  measure() {
    this.zoneT = 0.4
    const els = [this.cash, this.objective, this.gear]
    if (this.dailyButton?.classList.contains('on')) els.push(this.dailyButton)
    if (this.root.classList.contains('started')) els.push(this.stats)
    if (this.lines.length) els.push(this.feed)
    if (this.combos.t > 0) els.push(this.combo)
    els.push(this.bottom)
    if (this.announceEl.classList.contains('on')) els.push(this.announceEl)
    if (this.titleT > 0) els.push(this.titleEl)
    if (this.prompt.classList.contains('on') && !document.body.classList.contains('touch-ui')) els.push(this.prompt)
    this.zones.length = 0
    for (const e of els) this.zones.push(e.getBoundingClientRect())
  }

  // Layout check for development: which lasting HUD pieces, touch buttons and Bloxity's reserved
  // corner cover each other right now. Brief pop-ups (announce, callout, combo, title) may cross
  // the middle and are left out. `__game.hud.overlaps()` in the console; with ?debug or in dev it
  // also runs after every resize and warns. See "HUD layout" in CLAUDE.md.
  overlaps() {
    const shown = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'
    const boxes = []
    const add = (name, e) => shown(e) && boxes.push([name, e.getBoundingClientRect()])
    for (const [name, e] of [['cash', this.cashText], ['goal', this.oText], ['goal bar', this.oBar], ['shield', this.oShield], ['next', this.oNext], ['counters', this.stats], ['health', this.bottom], ['settings', this.gear]]) add(name, e)
    if (this.dailyButton) add('daily', this.dailyButton)
    this.lines.forEach((l, i) => add(`feed ${i}`, l.el))
    for (const e of document.querySelectorAll('.touch-root .touch-btn')) add(`button ${e.textContent.trim() || e.className.replace('touch-btn', '').trim()}`, e)
    const reserved = (this.reserved ?? []).map((a) => [`Bloxity ${a.id}`, { left: a.left, top: a.top, right: a.left + a.width, bottom: a.top + a.height }])
    const hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1
    const found = []
    boxes.forEach(([a, r], i) => {
      for (const [b, q] of boxes.slice(i + 1)) if (!(a.startsWith('button') && b.startsWith('button')) && hit(r, q)) found.push(`${a} x ${b}`)
      if (!a.startsWith('button')) for (const [b, q] of reserved) if (hit(r, q)) found.push(`${a} x ${b}`)
    })
    return found
  }

  // --- Settings ---------------------------------------------------------------------------------
  buildSettings() {
    const s = this.settings
    this.inputs = {}
    this.panel = $('div', 'panel-wrap', this.root)
    const p = $('div', 'panel', this.panel, '<h2>Settings</h2>')
    const row = (label, control) => {
      const r = $('label', 'row', p, `<span>${label}</span>`)
      r.append(control)
    }
    const slider = (key, min, max) => {
      const i = document.createElement('input')
      Object.assign(i, { type: 'range', min, max, step: 0.05, value: s[key] })
      i.addEventListener('input', () => this.callbacks.onSetting(key, Number(i.value)))
      return (this.inputs[key] = i)
    }
    row('Music', slider('music', 0, 1))
    row('Effects', slider('sfx', 0, 1))
    row('Camera speed', slider('sensitivity', 0.3, 2.5))
    const seg = (this.inputs.quality = $('div', 'seg'))
    for (const q of ['auto', 'low', 'medium', 'high']) {
      const b = $('button', s.quality === q ? 'on' : '', seg, q[0].toUpperCase() + q.slice(1))
      b.addEventListener('click', (e) => {
        e.preventDefault()
        for (const o of seg.children) o.classList.toggle('on', o === b)
        this.callbacks.onSetting('quality', q)
      })
    }
    row('Graphics', seg)
    const shake = (this.inputs.reducedShake = document.createElement('input'))
    Object.assign(shake, { type: 'checkbox', checked: s.reducedShake })
    shake.addEventListener('change', () => this.callbacks.onSetting('reducedShake', shake.checked))
    row('Reduced shake', shake)
    const buttons = $('div', 'p-buttons', p)
    const reset = $('button', 'reset', buttons, 'Restart game')
    let armed = 0
    reset.addEventListener('click', () => {
      // Two presses, so progress is never lost by accident.
      if (!armed) {
        reset.textContent = 'Erase progress?'
        armed = setTimeout(() => ((armed = 0), (reset.textContent = 'Restart game')), 3000)
        return
      }
      if (this.callbacks.onReset()) return
      clearTimeout(armed)
      armed = 0
      reset.textContent = 'Server offline'
      setTimeout(() => (reset.textContent = 'Restart game'), 3000)
    })
    $('button', 'play', buttons, 'Resume').addEventListener('click', () => this.toggleSettings(false))
    this.panel.addEventListener('click', (e) => e.target === this.panel && this.toggleSettings(false))
  }
  // The controls show settings that arrived from the server.
  syncSettings() {
    const s = this.settings
    for (const key of ['music', 'sfx', 'sensitivity']) this.inputs[key].value = s[key]
    for (const b of this.inputs.quality.children) b.classList.toggle('on', b.textContent.toLowerCase() === s.quality)
    this.inputs.reducedShake.checked = s.reducedShake
  }
  toggleSettings(on = !this.panel.classList.contains('on')) {
    this.panel.classList.toggle('on', on)
    this.callbacks.onOpen(on)
  }
}

function retrigger(e, cls) {
  // Two alternating copies of each keyframe restart the animation without forcing layout.
  const a = `${cls}-a`
  const b = `${cls}-b`
  const useB = e.classList.contains(a)
  e.classList.remove(a, b)
  e.classList.add(useB ? b : a)
}
