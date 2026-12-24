// The rest of the Bloxity integration (https://docs.bloxity.io/#html5): emotes, chat bubbles,
// friends, leaderboard, badges, ads, the death screen and video rewards. Everything is optional:
// without the SDK (dev mode, blocked CDN) none of it shows and the game plays as before.
import './platform.css'
import { sdk } from './bloxity.js'
import { COARSE_POINTER, LIFE, VIDEO_ITEM } from './config.js'

const attempt = (fn) => {
  try {
    return fn()
  } catch (err) {
    console.warn('[bloxity]', err)
    return undefined
  }
}
const BOARDS = [
  { id: 'kills', label: 'Eliminations', order: 'desc', mode: 'best', format: 'number' },
  { id: 'cash', label: 'Richest Tycoons', order: 'desc', mode: 'best', format: 'compact' },
]
const DEATH_WAIT = 15 // s: never keep a hero down longer than this for the death screen

export function initPlatform({ sim, net, stage, hud, audio, analytics, tracker, setAdBreak }) {
  const SDK = sdk()
  const off = { update() {}, roster() {}, panel() {}, item() {} }
  if (!SDK) return off

  // --- Emotes and walk styles --------------------------------------------------------------
  attempt(() => SDK.game.registerFeature('emotes'))
  attempt(() => SDK.game.registerFeature('walks'))
  const emote = (id) => {
    void stage.avatars.emote(id)
    net.say('emote', id)
  }
  attempt(() =>
    SDK.player.onEvent((event, data) => {
      if (event === 'play_emote') emote(String(data?.id ?? data?.emoteId ?? data ?? ''))
      else if (event === 'stop_emote') emote('')
      else if (event === 'pointer_lock_changed' && data === false) sim.player.intent.mx = sim.player.intent.mz = 0
    }),
  )

  // --- Chat bubbles over the players' heads ----------------------------------------------------
  attempt(() =>
    SDK.chat?.onMessage((m) => {
      const team = m.isLocalPlayer ? 0 : net.localRoster.findIndex((r, i) => i && r?.id && r.id === m.userId)
      const text = attempt(() => SDK.chat.bubbleText?.(m)) ?? m.text
      if (team >= 0 && text) stage.bubbles.say(team, text)
    }),
  )

  // --- Leaderboard and badges (online the server reports them too) ----------------------------------
  attempt(() => SDK.leaderboard?.define(BOARDS))
  const sent = {}
  const submit = () => {
    if (net.online) return
    for (const [id, v] of [['kills', sim.teams[0].kills], ['cash', sim.teams[0].cash]]) {
      if (!sim.director.tutorialDone || v <= (sent[id] ?? 0)) continue
      sent[id] = v
      attempt(() => SDK.leaderboard?.submit(id, v)?.catch?.(() => {}))
    }
  }
  setInterval(submit, 60_000)
  addEventListener('pagehide', submit)
  attempt(() => SDK.badges?.onEarned((b) => hud.announce('BADGE EARNED!', 'gold', String(b?.name ?? '').replace(/[<>&]/g, ''), 2.2)))

  // --- Ads ----------------------------------------------------------------------------------------
  attempt(() => SDK.ads?.declareScreens({ panel: true, gameplay: true }))
  attempt(() => SDK.ads?.onBreakStart(() => setAdBreak(true)))
  attempt(() => SDK.ads?.onBreakEnd(() => setAdBreak(false)))
  const adsReady = () => !!attempt(() => SDK.ads?.isAvailable() && SDK.videoRewards)
  let config = null
  attempt(() => Promise.resolve(SDK.videoRewards?.getConfig()).then((c) => (config = c)).catch(() => {}))

  async function watch(placement, run) {
    setAdBreak(true)
    try {
      const r = await run()
      const done = r?.status === 'completed'
      analytics.ad(done ? 'Show' : 'FailedShow', placement)
      if (done) analytics.ad('RewardReceived', placement)
      return r
    } catch {
      analytics.ad('FailedShow', placement)
      return null
    } finally {
      setAdBreak(false)
    }
  }

  // --- Death screen and the rewarded revive ------------------------------------------------------
  const revive = document.createElement('button')
  revive.type = 'button'
  revive.className = 'revive-ad'
  revive.textContent = `▶ Watch a video: revive here${COARSE_POINTER ? '' : ' (G)'}`
  revive.hidden = true
  document.body.append(revive)
  let death = null // { uid, handle, t, spot }
  let used = 0 // video revives this run (a run ends with a normal respawn)
  let watching = false

  const release = () => {
    if (!death) return
    if (net.online) net.say('hold', false)
    else sim.player.hold = 0
  }
  async function watchRevive() {
    if (revive.hidden || watching) return
    watching = true
    revive.hidden = true
    const uid = death.uid
    const r = await watch('revive', () => SDK.videoRewards.watchRevive())
    watching = false
    if (r?.status !== 'completed' || !death || death.uid !== uid) return release()
    used++
    death.revived = true
    if (net.online) net.say('revive', { token: r.rewardToken })
    else sim.reviveAt(sim.player, death.spot.x, death.spot.z)
    attempt(() => SDK.deathScreen?.hide())
  }
  revive.addEventListener('click', watchRevive)
  addEventListener('keydown', (e) => e.code === 'KeyG' && !e.repeat && watchRevive())

  function updateDeath(dt) {
    const me = sim.player
    if (me.state !== LIFE.DEAD) {
      if (!death) return
      if (!death.revived) used = 0
      attempt(() => SDK.deathScreen?.hide())
      revive.hidden = true
      death = null
      return
    }
    if (!death) {
      death = { uid: me.uid, t: 0, spot: { x: me.x, z: me.z }, handle: attempt(() => SDK.deathScreen?.show()), revived: false, done: false }
      // The hero waits for the death screen's own countdown.
      if (death.handle) {
        if (net.online) net.say('hold', true)
        else me.hold = sim.time + DEATH_WAIT
      }
      if (adsReady() && config?.revive?.enabled !== false && used < (config?.revive?.perRun ?? 1)) {
        revive.hidden = false
        tracker.count('Ads:ReviveOffered')
        document.exitPointerLock?.()
      }
    }
    death.t += dt
    if (!death.handle || death.done || watching) return
    if (attempt(() => death.handle.respawn()) || death.t > DEATH_WAIT) {
      death.done = true
      revive.hidden = true
      release()
    }
  }

  // --- Video item: the Cash Stash (in the settings panel) --------------------------------------------
  const stash = document.createElement('button')
  stash.type = 'button'
  stash.className = 'stash-ad'
  stash.hidden = true
  hud.panel.querySelector('.panel')?.append(stash)
  let progress = 0 // the server's count once in a room
  const label = () => (stash.textContent = `▶ Cash Stash: $${VIDEO_ITEM.cash} for ${VIDEO_ITEM.videos} videos (${progress}/${VIDEO_ITEM.videos})`)
  label()
  stash.addEventListener('click', async (e) => {
    e.preventDefault()
    const r = await watch('cash_stash', () => SDK.videoRewards.watchItem(VIDEO_ITEM.id))
    if (r?.status !== 'completed') return
    if (net.online) return net.say('item', { id: VIDEO_ITEM.id, token: r.rewardToken })
    progress = (progress + 1) % VIDEO_ITEM.videos
    if (!progress) {
      sim.teams[0].cash += VIDEO_ITEM.cash
      tracker.earn('video', VIDEO_ITEM.cash)
    }
    label()
  })

  // --- Friends ------------------------------------------------------------------------------------
  attempt(() => SDK.game.registerFeature('play_with_friends'))
  let known = null

  return {
    update: updateDeath,
    roster(list) {
      const names = new Set(list.filter((r, i) => i && r?.human).map((r) => r.name))
      for (const name of names) if (!known?.has(name)) attempt(() => (known ? SDK.game.playerJoined(name) : SDK.game.playerInRoom(name)))
      known = list.length ? names : null
    },
    item(m) {
      if (m.granted) tracker.earn('video', VIDEO_ITEM.cash)
      progress = m.progress
      label()
    },
    panel(open) {
      stash.hidden = !adsReady()
      attempt(() => (open ? SDK.ads?.screen('panel') : SDK.ads?.hideScreen()))
      attempt(() => (open ? SDK.game.gameplayEnd() : SDK.game.gameplayStart()))
    },
  }
}
