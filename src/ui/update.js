// "New update! Reloading..." (docs/updates/safe-updates.md, section 4). The server turned this page
// away because it is another build; nothing is lost, since a refused page never took a seat and its
// progress stays as the server stored it. The page reloads by itself once. The address remembers that
// (the game keeps nothing in the browser), so a page that is still another build after its reload
// shows a Reload button instead and never loops. It sits over the sky, below the cash and objective.
const MARK = 'updated'
const RELOAD_MS = 1200
let shown = null

const url = () => new URL(location.href)
export const reloadedOnce = () => url().searchParams.has(MARK)

function box() {
  const el = document.createElement('div')
  el.setAttribute('role', 'status')
  el.style.cssText = [
    'position:fixed', 'left:50%', 'top:34%', 'transform:translateX(-50%)', 'z-index:40',
    'display:flex', 'align-items:center', 'gap:12px', 'max-width:calc(100vw - 24px)', 'box-sizing:border-box',
    'padding:10px 16px', 'border-radius:12px', 'background:rgba(8,12,24,0.88)', 'border:2px solid #ffd34d',
    'color:#fff', "font:700 18px/1.2 Fredoka, 'Arial Rounded MT Bold', 'Arial Black', sans-serif", 'pointer-events:auto',
  ].join(';')
  document.body.appendChild(el)
  return el
}

function reload() {
  const next = url()
  next.searchParams.set(MARK, '1')
  location.replace(next.href)
}

// Called when a join was refused for its version. Returns 'reload' or 'button'.
export function showUpdate() {
  if (shown) return shown.kind
  const el = box()
  if (!reloadedOnce()) {
    el.textContent = 'New update! Reloading...'
    shown = { el, kind: 'reload' }
    setTimeout(reload, RELOAD_MS)
    return 'reload'
  }
  const text = document.createElement('span')
  text.textContent = 'New update!'
  text.style.whiteSpace = 'nowrap'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = 'Reload'
  button.style.cssText = 'min-width:96px;min-height:44px;padding:0 18px;border:0;border-radius:10px;background:#ffd34d;color:#1b1f2e;font:inherit;cursor:pointer;touch-action:manipulation'
  button.addEventListener('click', () => location.reload())
  el.append(text, button)
  shown = { el, kind: 'button' }
  return 'button'
}

// Joined a room of the same build: the message goes and the next update may reload by itself again.
export function joinedUpToDate() {
  if (shown) {
    shown.el.remove()
    shown = null
  }
  if (!reloadedOnce()) return
  const next = url()
  next.searchParams.delete(MARK)
  history.replaceState(history.state, '', next.href)
}
