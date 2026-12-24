// The Team menu: a tube per Clone Machine, the clones the player owns, and the ones still for sale.
// It only shows the state of the base and asks for changes; the rules are in sim/base.js.
import './team.css'
import { BASE_LEVELS, CLONE_TYPES, TRAINING } from '../config.js'
import { checkBuy, checkTrain, GUIDE, MAX_TRAINING, owns, SLOTS, slotLevel, statsOf, trainingOf, trainingPrice, TYPE_KEYS, unlockLevel } from '../sim/base.js'

const LOCK = '<svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="3"/><rect x="4" y="11" width="16" height="11" rx="2.5" fill="currentColor"/></svg>'
const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>'
const TICK = '<svg viewBox="0 0 24 24"><path d="M5 13l5 5L19 7" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z" fill="#ff4d55"/></svg>'
const BLADE = '<svg viewBox="0 0 24 24"><path d="M21 3 10 14l2 2L22 6V3z" fill="#e8eef8"/><path d="M6 12l6 6-2 1-5-5zM8 16l-5 5" stroke="#e0ab35" stroke-width="2.500" fill="#e0ab35" stroke-linecap="round"/></svg>'
const HAND = '<div class="t-hand">👉</div>'

const el = (tag, cls, parent, html = '') => {
  const e = document.createElement(tag)
  if (tag === 'button') e.type = 'button'
  e.className = cls
  e.innerHTML = html
  parent?.append(e)
  return e
}
const cash = (v) => `$${v.toLocaleString('en-US')}`
// Shown with the plain clone as 100. Damage counts how fast the type hits.
const numbers = (type, level = 0) => {
  const s = statsOf('clone', type, '', level)
  const c = statsOf('clone', 'clone')
  return [Math.round((s.hp / c.hp) * 100), Math.round(((s.damage * s.attack) / (c.damage * c.attack)) * 100)]
}
const upper = (type) => CLONE_TYPES[type].name.toUpperCase()

export class TeamMenu {
  // hooks: sim, portraits, buy(type), train(type) and assign(slot, type) -> '' or a refusal, onOpen(open), sound(name)
  constructor(root, hooks) {
    Object.assign(this, hooks)
    this.on = false
    this.pick = '' // clone waiting for a tube
    this.slot = -1 // tube waiting for a clone
    this.key = ''
    this.wrap = el('div', 'team-wrap', root)
    const p = (this.panel = el('div', 'team', this.wrap))
    const head = el('div', 't-head', p, '<h2>YOUR TEAM</h2><span class="t-msg"></span><b class="t-cash"></b>')
    this.message = head.querySelector('.t-msg')
    this.cashText = head.querySelector('.t-cash')
    const x = el('button', 't-close', head, '✕')
    x.setAttribute('aria-label', 'Close')
    x.addEventListener('click', () => this.close())
    const body = el('div', 't-body', p)
    const tubes = el('div', 't-tubes', body)
    this.tubes = Array.from({ length: SLOTS }, (_, s) => {
      const t = el('button', 't-tube', tubes, '<div class="t-glass"><img alt="" draggable="false"><i></i></div><span></span>')
      t.dataset.slot = s
      t.addEventListener('click', () => this.onTube(s))
      return t
    })
    const lower = el('div', 't-lower', body)
    const list = (cls, title, note) => {
      const s = el('section', cls, lower, `<h3>${title}${note ? `<small>${note}</small>` : ''}</h3>`)
      const l = el('div', 't-list', s)
      l.addEventListener('wheel', (e) => (l.scrollLeft += e.deltaY || e.deltaX), { passive: true })
      return l
    }
    this.mine = list('t-mine', 'MY CLONES', 'Drag into a tube, or tap both')
    this.shop = list('t-shop', 'BUY NEW CLONES', '')
    this.wrap.addEventListener('click', (e) => e.target === this.wrap && this.close())
    this.installDrag()
    this.portraits.onImage = () => (this.key = '')
  }

  open(slot = -1) {
    if (this.on) return
    this.on = true
    this.pick = ''
    this.slot = -1
    this.key = ''
    this.say('')
    this.update()
    // Opened at an empty machine: the next clone chosen goes there.
    if (slot >= 0 && !this.sim.machines[0][slot].type) this.select(slot)
    this.wrap.classList.add('on')
    this.shop.scrollLeft = this.mine.scrollLeft = 0
    this.onOpen(true)
  }
  close() {
    if (!this.on) return
    this.on = false
    this.endDrag()
    this.wrap.classList.remove('on')
    this.onOpen(false)
  }

  say(html, bad = false) {
    this.message.innerHTML = html
    this.message.classList.toggle('bad', bad)
  }
  refuse(why, price = 0) {
    const need = price - this.sim.teams[0].cash
    this.say({ cash: `Need ${cash(Math.max(0, need))} more`, locked: 'Evolve your base first', early: 'Win your first fight first', max: 'Fully trained!' }[why] ?? 'Not possible right now', true)
    this.sound('denied')
  }

  // --- Drawing: only when something it shows has changed ---------------------------------------
  update() {
    if (!this.on) return
    const { sim } = this
    const t = sim.teams[0]
    const stage = sim.director.stage
    const money = TYPE_KEYS.map((k) => +(CLONE_TYPES[k].price <= t.cash)).join('')
    const drills = TYPE_KEYS.map((k) => `${trainingOf(t, k)}${checkTrain(sim, 0, k)}`)
    const key = `${drills}/${t.level}/${t.owned}/${sim.machines[0].map((m) => m.type)}/${money}/${stage}/${this.portraits.version}`
    if (t.cash !== this.cash) {
      this.cash = t.cash
      this.cashText.textContent = cash(t.cash)
    }
    if (key === this.key) return
    this.key = key
    const machines = BASE_LEVELS[t.level].machines
    this.tubes.forEach((e, s) => {
      const type = s < machines ? sim.machines[0][s].type : ''
      const state = s >= machines ? 'locked' : type ? 'full' : 'empty'
      e.dataset.state = state
      e.style.setProperty('--c', type ? CLONE_TYPES[type].color : '')
      const img = e.querySelector('img')
      if (type) this.picture(img, type)
      img.hidden = !type
      e.querySelector('i').innerHTML = state === 'locked' ? LOCK : state === 'empty' ? PLUS : ''
      e.querySelector('span').textContent = state === 'locked' ? `LOCKED · LV ${slotLevel(s)}` : type ? upper(type) : TYPE_KEYS.some((k) => owns(t, k) && !sim.machines[0].some((m) => m.type === k)) ? 'PICK A CLONE' : 'BUY A CLONE'
    })
    const card = (type, foot, cls = '') => {
      const level = trainingOf(t, type)
      const [hp, dmg] = numbers(type, level)
      const stars = TRAINING.stars.filter((l) => level >= l).length
      const c = CLONE_TYPES[type]
      return `<div class="t-card ${cls}" data-type="${type}" style="--c:${c.color}"><div class="t-pic"><img alt="" draggable="false" src="${this.portraits.images[type] ?? ''}">${c.capacity > 1 ? `<em>${c.capacity} CAPACITY</em>` : ''}${stars ? `<s>${'★'.repeat(stars)}</s>` : ''}</div><b>${upper(type)}</b><p>${c.role}</p><div class="t-stats">${HEART}${hp}${BLADE}${dmg}</div>${foot}</div>`
    }
    const equipped = (k) => sim.machines[0].some((m) => m.type === k)
    const drill = (k) => {
      const no = checkTrain(sim, 0, k)
      const level = trainingOf(t, k)
      return `<button type="button" class="t-buy t-train ${no === 'max' || no === 'early' ? 'grey' : no ? 'red' : 'green'}">${no === 'max' ? 'FULLY TRAINED' : `<small>TRAIN ${level}/${MAX_TRAINING}</small>${cash(trainingPrice(t, k))}`}</button>`
    }
    this.mine.innerHTML = TYPE_KEYS.filter((k) => owns(t, k)).map((k) => card(k, drill(k) + (equipped(k) ? `<u>${TICK}</u>` : '') + (stage === GUIDE.SECOND && k === 'boxer' ? HAND : ''), equipped(k) ? 'worn' : '')).join('')
    this.shop.innerHTML = TYPE_KEYS.filter((k) => !owns(t, k)).sort((a, b) => unlockLevel(a) - unlockLevel(b) || CLONE_TYPES[a].price - CLONE_TYPES[b].price).map((k) => {
      const no = checkBuy(sim, 0, k)
      const { price } = CLONE_TYPES[k]
      const locked = no === 'locked'
      return card(k, `<button type="button" class="t-buy ${locked ? 'grey' : no ? 'red' : 'green'}">${locked ? `EVOLUTION ${unlockLevel(k)}` : price ? cash(price) : 'FREE'}</button>${stage === GUIDE.BOXER && k === 'boxer' ? HAND : ''}`, locked ? 'shut' : '')
    }).join('') || '<p class="t-all">You own every clone!</p>'
    this.mark()
  }
  picture(img, type) {
    const src = this.portraits.images[type] ?? ''
    if (img.getAttribute('src') !== src) img.src = src
  }
  // Highlights for the clone or tube that was chosen first.
  mark() {
    for (const c of this.mine.children) c.classList.toggle('picked', c.dataset.type === this.pick)
    this.tubes.forEach((e, s) => {
      e.classList.toggle('picked', s === this.slot)
      e.classList.toggle('ready', !!this.pick && e.dataset.state !== 'locked')
    })
  }

  // --- Choosing: clone then tube, or tube then clone ---------------------------------------------
  select(slot) {
    this.slot = slot
    this.pick = ''
    this.say('Now pick a clone')
    this.mark()
  }
  onTube(s) {
    if (this.tubes[s].dataset.state === 'locked') return this.refuse('locked')
    if (this.pick) return this.put(s, this.pick)
    if (this.slot === s) {
      this.slot = -1
      this.say('')
      this.mark()
      return
    }
    this.sound('ui')
    this.select(s)
  }
  onClone(type) {
    if (this.slot >= 0) return this.put(this.slot, type)
    this.pick = this.pick === type ? '' : type
    this.say(this.pick ? 'Now tap a tube' : '')
    this.sound('ui')
    this.mark()
  }
  put(slot, type) {
    this.pick = ''
    this.slot = -1
    this.mark()
    const no = this.assign(slot, type)
    if (no) return this.refuse(no)
    this.say(`${CLONE_TYPES[type].name} is in machine ${slot + 1}!`)
    this.sound('latch')
  }
  purchase(type) {
    const no = this.buy(type)
    if (no) return this.refuse(no, CLONE_TYPES[type].price)
    this.slot = -1
    this.say(`${CLONE_TYPES[type].name} unlocked!`)
    this.sound('built')
  }

  drill(type) {
    const t = this.sim.teams[0]
    const level = trainingOf(t, type) + 1
    const no = this.train(type)
    if (no) return this.refuse(no, trainingPrice(t, type))
    this.say(`${CLONE_TYPES[type].name} trained to level ${level}: more health and damage!`)
    this.sound('built')
  }

  // --- Dragging a card into a tube. Sideways still scrolls the list on touch screens. -----------------
  installDrag() {
    this.shop.addEventListener('click', (e) => {
      const type = e.target.closest('.t-buy') && e.target.closest('.t-card').dataset.type
      if (type) this.purchase(type)
    })
    this.mine.addEventListener('click', (e) => {
      const type = e.target.closest('.t-train') && e.target.closest('.t-card').dataset.type
      if (type) this.drill(type)
    })
    this.mine.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.t-card')
      if (!card || e.button !== 0 || e.target.closest('.t-train')) return
      this.drag = { id: e.pointerId, type: card.dataset.type, x: e.clientX, y: e.clientY, ghost: null }
    })
    const over = (e) => {
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.t-tube')
      return t && t.dataset.state !== 'locked' ? Number(t.dataset.slot) : -1
    }
    addEventListener('pointermove', (e) => {
      const d = this.drag
      if (!d || e.pointerId !== d.id) return
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return
        d.ghost = el('img', 't-ghost', this.wrap)
        d.ghost.src = this.portraits.images[d.type] ?? ''
      }
      d.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
      const s = over(e)
      this.tubes.forEach((t, i) => t.classList.toggle('over', i === s))
    })
    addEventListener('pointerup', (e) => {
      const d = this.drag
      if (!d || e.pointerId !== d.id) return
      const s = d.ghost ? over(e) : -1
      this.endDrag()
      if (!d.ghost) this.onClone(d.type)
      else if (s >= 0) this.put(s, d.type)
    })
    // The browser took the gesture to scroll the list.
    addEventListener('pointercancel', (e) => this.drag?.id === e.pointerId && this.endDrag())
  }
  endDrag() {
    this.drag?.ghost?.remove()
    this.drag = null
    this.tubes.forEach((t) => t.classList.remove('over'))
  }
}
