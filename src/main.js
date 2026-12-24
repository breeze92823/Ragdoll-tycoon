// Boot and main loop: input -> simulation -> stage -> camera -> HUD -> render.
import { NoToneMapping, BasicShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import * as bloxity from './bloxity.js'
import { setCameraSensitivity, getYaw, syncYawToPlayer, update as updateCamera } from './camera.js'
import { AI, CAMERA, COARSE_POINTER, DEFAULT_SETTINGS, DEV_MODE, FONT, TEAMS } from './config.js'
import { Audio } from './audio/audio.js'
import { initPlatform } from './platform.js'
import { Quality } from './quality.js'
import { Sim } from './sim/sim.js'
import { NetGame } from './net/netgame.js'
import { avatarJson, walkId } from './net/identity.js'
import { Hud } from './ui/hud.js'
import { inputState, install as installInput, onKey } from './input.js'
import { isFirstPerson, onModeChanged, toggleMode } from './modes.js'
import { bindMap } from './physics.js'
import { mirrorPlayer } from './player.js'
import { installTouch } from './touch.js'
import { actions, installActions, releaseActions } from './ui/actions.js'
import { Arrows } from './view/arrows.js'
import { Ragdolls } from './view/ragdolls.js'
import './view/shadows.js'
import { Shake } from './view/shake.js'
import { Stage } from './view/stage.js'

bloxity.init()
// Nothing is saved in the browser: the server keeps a signed-in player's progress and settings.
const settings = { ...DEFAULT_SETTINGS }
const changed = {} // settings touched on this page: these win over the server's copy

const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = NoToneMapping
renderer.shadowMap.type = BasicShadowMap
renderer.info.autoReset = false
renderer.shadowMap.autoUpdate = !COARSE_POINTER
document.body.prepend(renderer.domElement)
const canvas = renderer.domElement
const scene = new Scene()
const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
const rig = new Shake(camera)
const audio = new Audio()

let paused = false
let adBreak = false
let platform = null
let lost = false

const hud = new Hud(settings, {
  onSetting(key, value) {
    settings[key] = changed[key] = value
    net.say('settings', changed)
    applySetting(key)
  },
  // Restart: the server wipes its copy first. False = it cannot be reached to do that.
  onReset() {
    if (net.online) net.say('reset')
    else if (bloxity.authState.user && sim.director.tutorialDone) return false
    else location.reload()
    return true
  },
  onOpen(open) {
    paused = open
    platform?.panel(open)
    actions.enabled = !open
    releaseActions()
    if (open) document.exitPointerLock?.()
    audio.play('ui')
  },
})
installInput(() => (bloxity.sdk() ? bloxity.showMenu() : hud.toggleSettings()), canvas)
onKey('KeyV', toggleMode)
onKey('KeyN', () => stage.world.toggleNight())
onKey('KeyR', () => goHome())
installTouch({ mode: toggleMode, day: () => stage.world.toggleNight(), respawn: () => goHome() })
hud.touchButton = installActions(canvas)

// Fonts are painted into the label atlas, so they must be ready first.
bloxity.loadingStep('Sharpening swords')
await Promise.all([
  Ragdolls.load(),
  Promise.race([Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`600 20px ${FONT}`)]), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}),
])

const sim = new Sim({ seed: (Math.random() * 1e9) | 0 })
let stage = null
let cold = true // materials still to be drawn once
let shadows = -1
const quality = new Quality(settings.quality, (preset, dpr) => {
  renderer.setPixelRatio(dpr)
  resize()
  if (!stage) return
  stage.applyQuality(preset)
  if (shadows !== (preset.shadows > 0)) {
    shadows = preset.shadows > 0
    renderer.shadowMap.enabled = shadows
    scene.traverse((o) => o.material && (o.material.needsUpdate = true))
    cold = true
  }
})
stage = new Stage(scene, sim, camera, hud, audio, rig, { ragdolls: 8 })
const arrows = new Arrows(scene)
const goHome = () => (net.online ? net.home() : sim.sendHome(sim.player))
// A server room when there is one; the game with bots otherwise.
const net = new NetGame(sim, {
  // Sign-in has to settle first, so the server knows whose save to load.
  ready: () => bloxity.authState.ready,
  joinOptions() {
    const user = bloxity.authState.user
    const options = { token: bloxity.getToken(), name: bloxity.sdk() ? bloxity.displayName() : '', avatar: avatarJson(), walk: walkId(), settings: changed, save: sim.director.tutorialDone ? sim.director.serialize() : null }
    if (import.meta.env.DEV || DEV_MODE) options.devId = devId()
    return { options, userId: user ? String(user._id || user.id) : undefined }
  },
  onState(online, room) {
    bloxity.updateRoom(online ? room : '')
    if (!online) applyRoster([])
  },
  onRoster: (roster) => applyRoster(roster),
  onEmote: (team, id) => stage.remotes.emote(team, id),
  onItem: (m) => platform.item(m),
  onWelcome(m) {
    platform.item({ progress: m.videoProgress })
    Object.assign(settings, m.settings)
    for (const key of Object.keys(m.settings ?? {})) applySetting(key)
    hud.syncSettings()
  },
  onWiped: () => location.reload(),
  reset() {
    for (const s of stage.show) s.uid = -1
  },
})
function applyRoster(roster) {
  platform?.roster(roster)
  stage.remotes.setRoster(roster)
  for (let team = 1; team < TEAMS.length; team++) stage.labels.rename(team, roster[team]?.name ?? TEAMS[team].name)
}
// Local testing without a sign-in: ?devId=name makes a local server keep that player's progress.
function devId() {
  return new URLSearchParams(location.search).get('devId') ?? ''
}
quality.push()

function applySetting(key) {
  if (key === 'music' || key === 'sfx') applyVolumes()
  if (key === 'quality') quality.set(settings.quality)
  if (key === 'sensitivity') setCameraSensitivity(settings.sensitivity)
  if (key === 'reducedShake') rig.reduced = settings.reducedShake
}
// The portal's volume sliders (80 = as set in the game) scale the game's own.
function applyVolumes() {
  const master = adBreak ? 0 : Math.min(1.25, bloxity.settings.master_volume / 80)
  audio.setVolumes(settings.music * master * Math.min(1.25, bloxity.settings.music_volume / 80), settings.sfx * master)
}
for (const k of ['music', 'sensitivity', 'reducedShake']) applySetting(k)
const applyAlpha = () => document.documentElement.style.setProperty('--ui-alpha', bloxity.settings.background_transparency)
bloxity.onSetting((key) => {
  if (key === 'master_volume' || key === 'music_volume') applyVolumes()
  if (key === 'background_transparency') applyAlpha()
})
applyAlpha()

function resize() {
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  hud.zoneT = 0
}
addEventListener('resize', resize)
window.visualViewport?.addEventListener('resize', resize)
resize()

// Portal settings only win when the player changes them, not when the portal reports defaults.
const booted = performance.now()
bloxity.onSetting((key, value) => {
  if (performance.now() - booted < 4000) return
  if (key === 'graphics_quality') quality.set(value === 'Ultra' ? 'high' : value.toLowerCase())
  if (key === 'camera_sensitivity') setCameraSensitivity(value)
  if (key === 'fullscreen') bloxity.requestFullscreen(value)
  if (key === 'show_fps') hud.debug.hidden = !value
})

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  lost = true
})
canvas.addEventListener('webglcontextrestored', () => {
  lost = false // three re-uploads every resource by itself
})
document.addEventListener('visibilitychange', () => {
  net.setAway(document.hidden)
  last = performance.now()
})
addEventListener('pagehide', () => bloxity.teardown())

// --- Player control ---------------------------------------------------------------
// The original input state drives the original movement rules (in the simulation).
const prompt = { type: '', id: -1 }
function drivePlayer() {
  const it = sim.player.intent
  const yaw = getYaw() + Math.PI // where the camera looks
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  const mv = inputState.move
  it.mx = s * mv.z - c * mv.x
  it.mz = c * mv.z + s * mv.x
  it.sprint = inputState.sprint
  if (inputState.jump) {
    inputState.jump = false
    it.jump = true
  }
  if (actions.attack) it.attack = true
  // In first person the body always faces the view; standing still, swings go where the camera looks.
  it.useFace = isFirstPerson() || (actions.attack && !mv.x && !mv.z)
  if (it.useFace) it.faceYaw = yaw
  sim.playerPrompt(prompt)
  it.reviveId = prompt.type === 'revive' && actions.held ? prompt.id : -1
  if (actions.interact) {
    if (prompt.type === 'kick') it.kick = true
    else if (prompt.type.startsWith('gate')) net.online ? net.useGate() : sim.useGate(sim.player)
  }
  actions.attack = actions.interact = false
}

// --- Debug overlay (F3, ` or ?debug) ------------------------------------------------------
const perf = { fps: 0, frames: 0, t: 0, worst: 0, cpu: 0, calls: 0, tris: 0 }
addEventListener('keydown', (e) => {
  if (e.code !== 'F3' && e.code !== 'Backquote') return
  e.preventDefault()
  hud.debug.hidden = !hud.debug.hidden
})
if (new URLSearchParams(location.search).has('debug')) hud.debug.hidden = false
function debugOverlay(ms, cpu) {
  perf.frames++
  perf.t += ms
  perf.worst = Math.max(perf.worst, ms)
  perf.cpu += (cpu - perf.cpu) * 0.05
  if (perf.t < 500) return
  perf.fps = (perf.frames * 1000) / perf.t
  if (!hud.debug.hidden) {
    const mem = performance.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'n/a'
    hud.debug.textContent = `fps ${perf.fps.toFixed(0)}  worst ${perf.worst.toFixed(0)} ms  cpu ${perf.cpu.toFixed(1)} ms\ncalls ${perf.calls}  tris ${(perf.tris / 1000).toFixed(0)}k\nbodies ${stage.ragdolls.activeBodies()}  chars ${sim.aliveCount()}  voices ${audio.voices.length}\nheap ${mem}  geo ${renderer.info.memory.geometries}  tex ${renderer.info.memory.textures}\n${quality.auto ? 'auto ' : ''}${quality.level}  dpr ${quality.dpr.toFixed(2)}`
  }
  perf.frames = perf.t = perf.worst = 0
}

// --- Loop -------------------------------------------------------------------------------------
let last = performance.now()
bindMap(sim)
mirrorPlayer(sim.player, 1)
syncYawToPlayer()
onModeChanged(() => (stage.firstPerson = isFirstPerson()))
bloxity.onRespawnRequest(goHome)
let identity = ''
bloxity.subscribeAuth(({ ready, user }) => {
  const id = user ? String(user._id || user.id) : ''
  // Signing in or out mid-session: join again so the server loads the right save.
  if (ready && id !== identity) {
    net.leave()
    // One account's progress never carries to the next.
    if (identity) {
      sim.load((Math.random() * 1e9) | 0)
      for (const s of stage.show) s.uid = -1
    }
  }
  if (ready) identity = id
})
bloxity.onAvatarChanged(() => net.say('avatar', { avatar: avatarJson(), walk: walkId() }))
bloxity.onProportionsChanged(() => net.say('avatar', { avatar: avatarJson(), walk: walkId() }))
let pollT = 0
sim.eventCount = 0
platform = initPlatform({
  sim,
  net,
  stage,
  hud,
  audio,
  // An ad covers the game: silent, and offline paused; in a room the bot AI takes over.
  setAdBreak(on) {
    adBreak = on
    releaseActions()
    net.setAway(on)
    applyVolumes()
  },
})

function frame(now) {
  const ms = now - last
  last = now
  if (lost || document.hidden) return
  const t0 = performance.now()
  const dt = Math.min(Math.max(ms, 0) / 1000, 0.1)
  if (!net.online && (pollT -= dt) <= 0) {
    pollT = 1
    net.poll()
  }
  // A shared room does not pause: the menu only stops this player's input.
  const frozen = (paused || adBreak) && !net.online
  if (!paused && !adBreak) drivePlayer()
  else if (net.online) {
    const it = sim.player.intent
    it.mx = it.mz = 0
    it.reviveId = -1
  }
  if (!net.update(dt) && !frozen) sim.update(dt)
  platform.update(dt)
  const step = frozen ? 0 : dt
  stage.update(step, frozen)

  const p = sim.player
  const me = stage.show[p.id]
  mirrorPlayer(p, sim.alpha)
  updateCamera(camera, dt)
  rig.update(dt)
  stage.world.update(stage.time, me.x, me.z, sim.director.stage === 'pad', step)
  arrows.update(stage.time, sim.director.stage === 'pad', me.x, me.z, stage.world.padX, stage.world.padZ, stage.particles.quads)
  stage.overlay(step, window.innerWidth, window.innerHeight)
  hud.update(dt, sim, sim.teams[0].cash - stage.notes.pending, prompt, stage.comboWindow)
  audio.update(dt, me.x, me.z, getYaw() + Math.PI, stage.intensity())

  renderer.info.reset()
  if (cold) {
    cold = false
    stage.warm(renderer)
  }
  // Phones refresh the shadow map every other frame.
  if (COARSE_POINTER && stage.frame % 2) renderer.shadowMap.needsUpdate = true
  renderer.render(scene, camera)
  perf.calls = renderer.info.render.calls
  perf.tris = renderer.info.render.triangles
  quality.frame(ms, perf.cpu)
  debugOverlay(ms, performance.now() - t0)
}
// The real avatar loads before play starts (or the stand-in is used after a few seconds).
for (let i = 0; i < 60 && !stage.avatars.ready; i++) await new Promise((r) => setTimeout(r, 60))
stage.avatars.onInstall = stage.remotes.onInstall = () => (cold = true)
renderer.setAnimationLoop(frame)
const boot = document.getElementById('boot')
boot.style.opacity = '0.99' // see-through, so what is behind it really gets drawn
await hud.warm()
boot.style.opacity = ''
boot.classList.add('done')
setTimeout(() => boot.remove(), 600)
bloxity.notifyFirstFrame()
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) window.__game = { AI, sim, net, stage, rig, quality, perf, input: inputState, actions, hud, audio, renderer, scene, camera, getYaw }
