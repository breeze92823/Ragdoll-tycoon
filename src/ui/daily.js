// The Daily button and its list: today's three quests and the daily chest. It only shows what the
// server said (sim.director.daily); quests pay by themselves and the chest is opened in the base.
import { DAILY } from '../config.js'
import { chestPay, questDone, questPay, questSize } from '../sim/daily.js'
import { goalText } from '../sim/rewards.js'

const el = (tag, cls, parent, html = '') => {
  const e = document.createElement(tag)
  if (tag === 'button') e.type = 'button'
  e.className = cls
  e.innerHTML = html
  parent?.append(e)
  return e
}
const cash = (v) => `$${v.toLocaleString('en-US')}`
const ICON = '<svg viewBox="0 0 24 24"><path d="M5 4h14v17H5z" fill="#fff4d6" stroke="#15151f" stroke-width="2" stroke-linejoin="round"/><path d="M9 2.500h6v4H9z" fill="#ffc62e" stroke="#15151f" stroke-width="1.800" stroke-linejoin="round"/><path d="M8 11l1.500 1.500L12 10M8 16l1.500 1.500L12 15M14 11.500h2.500M14 16.500h2.500" fill="none" stroke="#23913f" stroke-width="1.800" stroke-linecap="round"/></svg>'

export class DailyMenu {
  // hooks: sim, onOpen(open)
  constructor(root, hooks) {
    Object.assign(this, hooks)
    this.on = false
    this.key = ''
    this.button = el('button', 'z daily-btn', root, `${ICON}<span>DAILY </span><b>0/3</b><kbd>Q</kbd>`)
    this.button.setAttribute('aria-label', 'Daily quests')
    this.button.addEventListener('click', () => this.toggle())
    this.count = this.button.querySelector('b')
    this.wrap = el('div', 'panel-wrap', root)
    const p = el('div', 'panel daily', this.wrap, '<h2>DAILY QUESTS</h2><div class="d-list"></div>')
    this.list = p.querySelector('.d-list')
    el('button', 'd-close', p, 'Close').addEventListener('click', () => this.close())
    this.wrap.addEventListener('click', (e) => e.target === this.wrap && this.close())
  }

  toggle() {
    if (this.on) this.close()
    else if (this.sim.director.daily) this.open()
  }
  open() {
    this.on = true
    this.wrap.classList.add('on')
    this.onOpen(true)
  }
  close() {
    if (!this.on) return
    this.on = false
    this.wrap.classList.remove('on')
    this.onOpen(false)
  }

  // Redrawn only when something it shows has changed.
  update() {
    const { sim } = this
    const d = sim.director.daily
    const { level } = sim.teams[0]
    const key = d ? `${JSON.stringify(d)}/${level}` : ''
    if (key === this.key) return
    this.key = key
    this.button.classList.toggle('on', !!d)
    if (!d) return this.close()
    const done = d.quests.filter(questDone).length
    this.count.textContent = `${done}/${d.quests.length}`
    this.button.classList.toggle('done', done === d.quests.length)
    this.button.classList.toggle('chest', d.ready)
    const row = (text, pay, n, max) => `<div class="d-row${n >= max ? ' done' : ''}"><div><b>${text}</b><div class="d-bar"><i style="transform:scaleX(${n / max})"></i><span>${n >= max ? 'DONE' : `${n} / ${max}`}</span></div></div><em>${cash(pay)}</em></div>`
    const chest = d.member ? `<div class="d-row d-chest${d.ready ? ' ready' : ' done'}"><div><b>Daily chest</b><p>${d.ready ? 'Ready! Open it in your base.' : 'Opened! Next chest tomorrow:'}</p></div><em>${cash(chestPay(d.chest))}</em></div>` : ''
    this.list.innerHTML = d.quests.map((q) => row(goalText({ kind: q.id, n: questSize(q.id) }), questPay(level), Math.min(q.n, questSize(q.id)), questSize(q.id))).join('') + row('Finish all three', DAILY.all * questPay(level), done, d.quests.length) + chest
  }
}
