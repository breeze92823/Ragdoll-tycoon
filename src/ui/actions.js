// Fighting inputs, added beside the original movement controls (input.js, touch.js), which
// stay as they were: click / tap to swing, E or a button to interact.
import { inputState } from '../input.js'
import { TOUCH } from '../config.js'

const SWORD = '<svg viewBox="0 0 48 48"><path d="M40 4 20 24l4 4L44 8V4zM17 25l-4 4 2 2-8 8 4 4 8-8 2 2 4-4z" style="fill:#fff;stroke:none"/></svg>'

export const actions = { attack: false, interact: false, held: false, enabled: true }

export function releaseActions() {
  actions.attack = actions.interact = actions.held = false
}

export function installActions(canvas) {
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && e.pointerType === 'mouse' && actions.enabled) actions.attack = true
  })
  // On hybrid devices the touch zones cover the canvas; a mouse click there swings too.
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button === 0 && e.target.classList?.contains('touch-zone') && actions.enabled) actions.attack = true
  })
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyE' || e.repeat || !actions.enabled) return
    actions.interact = actions.held = true
  })
  addEventListener('keyup', (e) => e.code === 'KeyE' && (actions.held = false))
  addEventListener('blur', releaseActions)
  document.addEventListener('visibilitychange', () => document.hidden && releaseActions())
  for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault())
  document.addEventListener('touchmove', (e) => !e.target.closest?.('.panel, .team') && e.preventDefault(), { passive: false })

  const root = document.querySelector('.touch-root')
  const button = (cls, html, down, up) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = `touch-btn ${cls}`
    b.innerHTML = html
    let x = 0
    let y = 0
    let id = null
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      id = e.pointerId
      x = e.clientX
      y = e.clientY
      try {
        b.setPointerCapture(id)
      } catch {
        // Already lifted.
      }
      if (actions.enabled) down()
    })
    // Sliding off the button turns the camera, so one thumb can fight and look.
    b.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return
      inputState.look.dx += (e.clientX - x) * TOUCH.lookScale
      inputState.look.dy += (e.clientY - y) * TOUCH.lookScale
      x = e.clientX
      y = e.clientY
    })
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, (e) => {
      if (e.pointerId !== id) return
      id = null
      up?.()
    })
    root.append(b)
    return b
  }
  button('attack', SWORD, () => (actions.attack = true))
  return button('interact', '<span></span><i></i>', () => (actions.interact = actions.held = true), () => (actions.held = false))
}
