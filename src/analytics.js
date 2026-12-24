// The GameAnalytics facade: every call to its SDK goes through here. Off without keys
// (VITE_GA_KEY, VITE_GA_SECRET), and a blocked or broken SDK never reaches the game.
// It is the one thing allowed to use browser storage: its own anonymous player id and unsent
// events. Never pass it a name, an account id, a room id or anything else about a person.
import { COARSE_POINTER } from './config.js'

const ENV = import.meta.env ?? {}
const KEY = ENV.VITE_GA_KEY || ''
const SECRET = ENV.VITE_GA_SECRET || ''
const enabled = !!(KEY && SECRET)
const AWAY_ENDS = 60_000 // ms hidden before the visit counts as over
const MAX_ERRORS = 5 // different ones per page

let ga = null // the SDK's namespace once it runs
let queue = [] // calls made before that
let started = false
const dims = { account: 'unknown', mode: 'solo' }

function call(fn) {
  if (!enabled) return
  if (!ga) {
    if (queue.length < 200) queue.push(fn)
    return
  }
  try {
    fn(ga.GameAnalytics, ga)
  } catch (err) {
    console.warn('[analytics]', err)
  }
}

export const design = (id, value) => call((G) => G.addDesignEvent(id, value))
// status: 'Start' or 'Complete'
export const progress = (status, group, step) => call((G, ns) => G.addProgressionEvent(ns.EGAProgressionStatus[status], group, step))
// flow: 'Source' (earned) or 'Sink' (spent)
export const cash = (flow, amount, type, item) => amount > 0 && call((G, ns) => G.addResourceEvent(ns.EGAResourceFlowType[flow], 'cash', amount, type, item))
// action: 'Show', 'FailedShow' or 'RewardReceived'
export const ad = (action, placement) => call((G, ns) => G.addAdEvent(ns.EGAAdAction[action], ns.EGAAdType.RewardedVideo, 'bloxity', placement))

const seen = new Set()
export function error(severity, message) {
  // Addresses can carry tokens and room ids.
  const text = String(message ?? '').replace(/\b(?:https?|wss?|blob):\S+/gi, '[url]').slice(0, 500)
  if (!text || seen.has(text) || seen.size >= MAX_ERRORS) return
  seen.add(text)
  call((G, ns) => G.addErrorEvent(ns.EGAErrorSeverity[severity], text))
}

// kind: 'guest', 'signed_in' or 'unknown' (bloxity.accountKind)
export function setAccount(kind) {
  dims.account = kind
  if (ga) call((G) => G.setCustomDimension01(dims.account))
}
export function setMode(online) {
  dims.mode = online ? 'online' : 'solo'
  if (ga) call((G) => G.setCustomDimension03(dims.mode))
}

// Called once it is known whether the player is a guest, so the visit is counted under the right
// kind of player. onLeave: the page is going away, last chance to report.
export async function start({ onLeave }) {
  if (!enabled || started) return
  started = true
  try {
    const ns = await import('gameanalytics')
    const G = ns.gameanalytics.GameAnalytics
    G.configureBuild(String(ENV.VITE_BUILD || 'local').slice(0, 32))
    G.configureAvailableCustomDimensions01(['guest', 'signed_in', 'unknown'])
    G.configureAvailableCustomDimensions02(['touch', 'desktop'])
    G.configureAvailableCustomDimensions03(['solo', 'online'])
    G.configureAvailableResourceCurrencies(['cash'])
    G.configureAvailableResourceItemTypes(['earned', 'base', 'clone', 'training'])
    G.setCustomDimension01(dims.account)
    G.setCustomDimension02(COARSE_POINTER ? 'touch' : 'desktop')
    G.setCustomDimension03(dims.mode)
    G.initialize(KEY, SECRET)
    ga = ns.gameanalytics
    for (const fn of queue.splice(0)) call(fn)
    G.addOnBeforeUnloadListener({ onBeforeUnload: onLeave })
    watchAway(G, onLeave)
  } catch (err) {
    queue = []
    console.info('[analytics] not available', err?.message ?? err)
  }
}

// The SDK only notices a closing page. A tab left in the background ends the visit after a minute;
// a quick look at another tab does not.
function watchAway(G, onLeave) {
  let since = 0
  let timer = 0
  let ended = false
  const end = () => {
    if (ended) return
    ended = true
    call(() => G.onStop())
  }
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer)
    if (document.hidden) {
      since = Date.now()
      onLeave()
      timer = setTimeout(end, AWAY_ENDS)
      return
    }
    // Phones stop the timers of a hidden page.
    if (since && Date.now() - since > AWAY_ENDS) end()
    since = 0
    if (ended) call(() => G.onResume())
    ended = false
  })
}
