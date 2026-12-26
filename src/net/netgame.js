// Playing in a server room. The server runs the battle; this mirrors its snapshots into the same
// Sim the views already draw (rotated so this player's base is base 0), a tenth of a second
// behind, and predicts only the player's own movement and swings. With no server, or after losing
// it, the single-player game with bots runs exactly as before.
import { BODY, ECONOMY, LIFE, SIM, TEAMS, WEAPONS } from '../config.js'
import { angleDiff } from '../core/math.js'
import { ACT } from '../sim/fighter.js'
import { collide } from '../sim/nav.js'
import { decodeSnapshot, NET_RATE, ROOM_SIZE, swapSlot, toServer } from '../sim/protocol.js'
import { describe, STAGE } from '../sim/director.js'
import { checkBuy, checkEvolve, checkTrain, readTraining, packBase, refreshBlocks, setLevel } from '../sim/base.js'
import { setSwitches } from '../sim/switches.js'
import { GAME_VERSION, VERSION_REFUSED } from '../sim/version.js'
import { hasServer, joinRoom, wantsRoomNow } from './net.js'

const DELAY = 0.1 // s the others are drawn behind, so there is always a newer snapshot to blend to
const SILENCE = 4000 // ms without a snapshot
const SNAP_DIST = 8 // m of disagreement before the own hero is put where the server has it
// The own hero's predicted actions: the server's copies of these events are skipped.
const PREDICTED = new Set(['windup', 'swing', 'jump', 'land', 'kick', 'home', 'reviveStart'])
const TAU = Math.PI * 2

// The server room's director: only what the HUD, the stage and saving read.
class NetDirector {
  constructor(sim) {
    this.sim = sim
    this.stage = STAGE.GOALS
    this.objective = { text: '', sub: '', value: 0, max: 0, reward: '' }
    this.tutorialDone = false // until the server says so: a new player must not be saved as done
    this.multi = 0
    this.goal = 0
    this.goalKills = 0
    this.daily = null // { quests, chest, ready, member } once the first steps are done
  }
  update() {}
  onDeath() {}
  apply(me) {
    this.stage = me.stage
    this.goal = me.goal
    this.goalKills = me.goalKills
    this.daily = me.daily ?? null
    this.tutorialDone = ![STAGE.PAD, STAGE.BUILD, STAGE.CLONE].includes(me.stage)
    this.sim.teams[0].owned = me.owned
    describe(this.objective, me.stage, me.goal, me.goalKills, this.sim.player.weapon)
  }
  serialize() {
    const t = this.sim.teams[0]
    return { v: 2, tutorialDone: this.tutorialDone, cash: t.cash, kills: t.kills, goal: this.goal, goalKills: this.goalKills, weapon: this.sim.player.weapon, ...packBase(this.sim, 0) }
  }
  open() {
    return this.tutorialDone
  }
}

export class NetGame {
  // hooks: joinOptions() -> {options, userId}; onState(online, info); onRoster(list); onEmote(local seat, id);
  // onItem(msg); reset() (the views forget what they were drawing); onOutdated() (the server is another build).
  constructor(sim, hooks) {
    this.sim = sim
    this.hooks = hooks
    this.room = null
    this.queue = []
    this.online = false // the room's first snapshot has arrived
    this.connecting = false
    this.retry = 2
    this.timer = 0
    this.roster = []
    this.localRoster = []
    this.away = false
    this.joinedAs = undefined // the account the server was last told about
    this.authTries = 0
    this.resume = '' // the server's ticket for this page's progress, for after a lost connection
    this.ids = 0 // connection serial: late messages of an old room are ignored
  }

  // Called every frame while offline and whenever something changed (sign-in).
  poll() {
    if (this.room || this.connecting || this.timer || !hasServer() || this.hooks.ready?.() === false) return
    const d = this.sim.director
    // New players join before stepping on the pad and build their machine in the room. Only someone
    // already part way through the offline tutorial (the server was unreachable) finishes it first.
    if (!wantsRoomNow() && d.stage !== STAGE.PAD && !(d.tutorialDone && d.stage !== STAGE.CELEBRATE)) return
    void this.connect()
  }

  async connect() {
    this.connecting = true
    try {
      const { options, userId } = this.hooks.joinOptions()
      this.joinedAs = userId
      const { room, relay } = await joinRoom({ ...options, resume: this.resume, v: GAME_VERSION }, userId)
      this.retry = 2
      this.attach(room, relay)
    } catch (err) {
      console.info(`[net] no server (playing with bots; retrying in ${this.retry}s)`, err?.message ?? err)
      if (err?.code === VERSION_REFUSED) this.hooks.onOutdated?.()
      this.wait()
    } finally {
      this.connecting = false
    }
  }

  wait(delay = this.retry) {
    this.retry = Math.min(this.retry * 2, 60)
    this.timer = setTimeout(() => (this.timer = 0), delay * 1000)
  }

  // The player signed in or out: the server switches accounts on the same connection, so they stay
  // in the room with their friends. Also run on every welcome, for a sign-in while joining.
  identify() {
    if (!this.room || this.seat < 0) return
    const { options, userId } = this.hooks.joinOptions()
    if (userId === this.joinedAs) return
    this.joinedAs = userId
    this.room.send('auth', options)
  }

  leave() {
    const room = this.room
    if (!room) return
    this.drop()
    void room.leave().catch(() => {})
  }

  attach(room, relay) {
    const serial = ++this.ids
    this.room = room
    this.seat = -1
    this.authTries = 0
    this.queue = []
    this.current = null
    this.teamsMsg = null
    const on = (type, fn) => room.onMessage(type, (m) => serial === this.ids && fn(m))
    on('welcome', (m) => {
      this.seat = m.seat
      this.resume = m.resume
      setSwitches(m.switches)
      this.hooks.onWelcome?.(m)
      this.roomRef = relay ? `${relay}~${room.roomId}` : room.roomId
      this.identify()
    })
    // Bloxity could not confirm the sign-in: the game goes on as a guest while it is tried again.
    on('auth', (m) => {
      this.hooks.onAuth?.(m.ok)
      if (m.ok) this.authTries = 0
      else if (this.authTries++ < 3) {
        setTimeout(() => {
          if (serial !== this.ids) return
          this.joinedAs = null
          this.identify()
        }, 3000 * this.authTries)
      }
    })
    on('roster', (list) => {
      this.roster = list
      this.applyRoster()
    })
    on('teams', (m) => (this.teamsMsg = m))
    on('s', (data) => this.seat >= 0 && this.push(decodeSnapshot(data, this.seat)))
    on('priv', (e) => this.onPriv(e))
    on('emote', (m) => this.hooks.onEmote?.(this.local(m.seat), m.id))
    on('base', (m) => this.hooks.onBase?.(m))
    on('item', (m) => this.hooks.onItem?.(m))
    on('reset', () => this.hooks.onWiped?.())
    on('switches', (m) => setSwitches(m))
    // A lost connection goes straight back to the bots and rejoins from the matchmaker (which is
    // also how players move off a server being replaced), so the SDK's own rejoin is off.
    if (room.reconnection) room.reconnection.enabled = false
    const lost = () => {
      if (serial !== this.ids) return
      this.leave()
      this.wait()
    }
    room.onLeave(lost)
    room.onDrop?.(lost)
    this.heard = performance.now()
    room.send('ready')
  }

  push(snap) {
    this.heard = performance.now()
    this.queue.push(snap)
    if (this.queue.length > 40) this.queue.shift() // a hidden tab draws nothing
  }

  // Back to the offline game with bots, on the progress held in memory.
  drop() {
    this.ids++
    setSwitches(null) // no room, no new features
    this.room = null
    this.roster = []
    this.localRoster = []
    if (!this.online) return
    this.online = false
    const { sim } = this
    sim.load((Math.random() * 1e9) | 0, this.director.tutorialDone ? this.director.serialize() : null)
    this.hooks.reset?.()
    this.hooks.onState?.(false)
  }

  local(seat) {
    return (seat - this.seat + ROOM_SIZE) % ROOM_SIZE
  }

  applyRoster() {
    this.localRoster = []
    // Names end up in the HUD's markup: nothing that could be read as HTML.
    for (const r of this.roster) this.localRoster[this.local(r.seat)] = { ...r, name: String(r.name).replace(/[<>&"'`]/g, '').slice(0, 24) || 'Player' }
    if (this.online) this.localRoster.forEach((r, i) => i && (this.sim.teams[i].name = r.name))
    this.hooks.onRoster?.(this.localRoster)
  }

  // First snapshot: the offline match is cleared and the room's takes its place.
  begin() {
    const { sim } = this
    this.online = true
    sim.net = true
    sim.director = this.director = new NetDirector(sim)
    for (const f of sim.fighters) f.active = false
    for (const g of sim.gates) g.locked = false
    sim.eventCount = 0
    const me = sim.player
    me.reset('hero', 0, 0, 0, 0, 1)
    me.active = true
    me.player = true
    me.uid = -1
    sim.teams[0].hero = me.id
    this.offset = null
    this.sendT = 0
    this.acc = 0
    this.sent = { revive: -1 }
    this.privs = []
    this.holdSnap = 0
    this.lastStun = 0
    this.moved = false
    this.hooks.reset?.()
    this.applyRoster()
    this.hooks.onState?.(true, this.roomRef)
  }

  // --- Per frame ---------------------------------------------------------------------------
  update(dt) {
    // A dead link can stay "open" for a long time: silence counts as lost.
    if (this.room && !this.away && performance.now() - this.heard > SILENCE) {
      this.leave()
      this.wait()
    }
    if (!this.room) return false
    if (!this.online) {
      if (this.queue.length < 1) return false
      this.begin()
    }
    const { sim, queue } = this
    const now = performance.now() / 1000
    const newest = queue.length ? queue[queue.length - 1].time : this.current.time
    const est = newest - now
    this.offset = this.offset === null || est > this.offset ? est : this.offset + (est - this.offset) * 0.02
    const t = now + this.offset - DELAY

    // A long pause (hidden tab): jump to the present and forget the old effects.
    const stale = queue.length > NET_RATE
    while (queue.length && (queue[0].time <= t || !this.current || queue.length > 6)) this.apply(queue.shift(), !stale)
    this.blend(t, dt)
    if (this.teamsMsg) this.applyTeams()
    // In the order the server sent them.
    for (const p of this.privs) p.due -= dt
    while (this.privs.length && this.privs[0].due <= 0) this.emitPriv(this.privs.shift().e)

    this.acc = Math.min(this.acc + dt, SIM.step * SIM.maxSteps)
    while (this.acc >= SIM.step) {
      this.acc -= SIM.step
      this.predict(SIM.step)
    }
    sim.alpha = this.acc / SIM.step
    this.send(dt)
    return true
  }

  // Collision shapes are worked out again only when something in the base changed.
  applyBase(i, snap) {
    const { sim } = this
    const t = sim.teams[i]
    const { level, cauldron } = snap.bases[i]
    let changed = t.cauldron !== cauldron
    t.cauldron = cauldron
    sim.machines[i].forEach((m, s) => {
      const n = snap.machines[i][s]
      changed ||= m.solid !== n.solid
      Object.assign(m, n)
    })
    if (t.level !== level) setLevel(sim, i, level)
    else if (changed) refreshBlocks(sim, i)
  }

  // Everything that is not a smooth motion, once per snapshot.
  apply(snap, effects) {
    const { sim } = this
    this.current = snap
    const me = sim.player
    for (let i = 0; i < ROOM_SIZE; i++) {
      Object.assign(sim.gates[i], snap.gates[i])
      this.applyBase(i, snap)
    }
    for (let i = 0; i < SIM.maxFighters; i++) {
      const s = snap.fighters[i]
      const f = sim.fighters[i]
      if (f === me) continue
      if (!s) {
        f.active = false // fields stay: events and ragdolls may still read them
        continue
      }
      const fresh = !f.active || f.uid !== s.uid
      if (fresh) {
        f.reset(s.kind, s.team, s.x, s.z, s.yaw, s.maxHp)
        f.active = true
        f.uid = s.uid
        f.look = s.team >= 0 ? TEAMS[s.team].look : 5
        if (s.type || s.mut) f.setType(s.type, s.mut)
        f.y = f.py = s.y
      }
      if (s.kind === 'hero') sim.teams[s.team].hero = i
      this.copyState(f, s)
      f.human = s.player
      f.sprinting = s.sprinting
      f.tutorial = s.tutorial
      f.weapon = s.weapon
      f.attack = s.attack
      if (f.act !== s.act) f.actT = s.actT
      f.act = s.act
      f.ai.target = s.targeting ? 0 : -1
      f.intent.useFace = s.useFace
      f.kx = s.tumbling ? 3 : 0
      f.kz = 0
      f.stun = s.stun
      f.hitstop = 0
    }
    this.applyOwn(snap.fighters.find((s) => s && s.kind === 'hero' && s.team === 0))
    if (effects) for (const e of snap.events) this.event(e)
    sim.crown = snap.crown
    sim.time = snap.time
  }

  copyState(f, s) {
    f.hp = s.hp
    f.maxHp = s.maxHp
    f.state = s.state
    f.protect = s.protect
    f.shield = s.shield
    f.armLost = s.armLost
    f.legLost = s.legLost
    f.downT = s.downT
    f.reviver = s.reviver
    f.reviveP = s.reviveP
    f.respawnT = s.respawnT
    f.hurtT = s.hurtT
  }

  applyOwn(s) {
    const { sim } = this
    const me = sim.player
    if (!s) return
    this.serverMe = s
    // Spawned or respawned by the server (or the first sight of it): go where it says.
    const far = Math.hypot(s.x - me.x, s.z - me.z) > SNAP_DIST && performance.now() > this.holdSnap
    if (me.uid !== s.uid) {
      me.reset('hero', 0, s.x, s.z, s.yaw, s.maxHp)
      me.active = true
      me.player = true
      me.uid = s.uid
      this.moved = true
    } else if (far && s.state !== LIFE.DEAD) {
      me.x = me.px = s.x
      me.z = me.pz = s.z
      this.moved = true
    }
    me.look = TEAMS[0].look
    const stunned = s.stun > this.lastStun + 0.02
    this.lastStun = s.stun
    this.copyState(me, s)
    me.slowT = s.slowed ? 0.2 : 0
    me.weapon = s.weapon
    if (stunned) {
      me.stun = s.stun
      if (me.act === ACT.ATTACK || me.act === ACT.KICK) me.act = ACT.NONE
    }
    if (me.state >= LIFE.DOWNED) {
      me.act = ACT.NONE
      me.reviving = -1
    } else if ((s.act === ACT.GETUP || s.act === ACT.VICTORY) && me.act === ACT.NONE) {
      me.act = s.act
      me.actT = s.actT
    }
  }

  // Positions and poses between the applied snapshot and the next one.
  blend(t, dt) {
    const { sim } = this
    const a = this.current
    const b = this.queue[0]
    const k = b && b.time > a.time ? Math.min(1, Math.max(0, (t - a.time) / (b.time - a.time))) : 0
    for (let i = 0; i < SIM.maxFighters; i++) {
      const f = sim.fighters[i]
      const s = a.fighters[i]
      if (f === sim.player || !f.active || !s || s.uid !== f.uid) continue
      const n = b?.fighters[i]?.uid === s.uid ? b.fighters[i] : s
      f.x = f.px = s.x + (n.x - s.x) * k
      f.z = f.pz = s.z + (n.z - s.z) * k
      f.y = f.py = s.y + (n.y - s.y) * k
      f.yaw = f.pyaw = s.yaw + angleDiff(s.yaw, n.yaw) * k
      f.vx = s.vx + (n.vx - s.vx) * k
      f.vz = s.vz + (n.vz - s.vz) * k
      f.vy = n.vy
      f.grounded = n.grounded
      const same = n.act === s.act && n.attack === s.attack && n.actT >= s.actT
      f.actT = same ? s.actT + (n.actT - s.actT) * k : f.actT + dt
      f.bladeAngle = same ? s.bladeAngle + (n.bladeAngle - s.bladeAngle) * k : s.bladeAngle
    }
    if (!b) return
    for (let i = 0; i < ROOM_SIZE; i++) {
      sim.gates[i].p = a.gates[i].p + (b.gates[i].p - a.gates[i].p) * k
      sim.machines[i].forEach((m, s) => {
        const from = a.machines[i][s].progress
        const to = b.machines[i][s].progress
        m.progress = to >= from ? from + (to - from) * k : to
      })
    }
  }

  fighter(id) {
    return id >= 0 ? this.sim.fighters[id] : null
  }

  event(e) {
    const { sim } = this
    const me = sim.player
    const a = this.fighter(e.a)
    const b = this.fighter(e.b)
    if (a === me && PREDICTED.has(e.type)) return
    if ((e.a >= 0 && !a.kind) || e.type === 'objective') return
    if (e.type === 'hit') {
      if (!a || !b) return
      a.hurtDir = angleDiff(a.yaw, Math.atan2(e.dx, e.dz))
      if (b === me) me.hitstop = Math.max(me.hitstop, 0.05)
    }
    if (e.type === 'death' && a === me) me.act = ACT.NONE
    sim.emit(e.type, a, b, e.x, e.y, e.z, e.dx, e.dz, e.v, e.flag, e.text)
  }

  applyTeams() {
    const { teams, training, me } = this.teamsMsg
    this.teamsMsg = null
    teams.forEach(([cash, kills], seat) => Object.assign(this.sim.teams[this.local(seat)], { cash, kills }))
    training?.forEach((code, seat) => readTraining(this.sim.teams[this.local(seat)], code))
    this.director.apply(me)
  }

  onPriv(e) {
    if (!this.online) return
    const turn = (this.seat * TAU) / ROOM_SIZE
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    if (e.type === 'knock') {
      this.sim.player.kx += e.dx * c - e.dz * s
      this.sim.player.kz += e.dz * c + e.dx * s
      return
    }
    if (e.x !== undefined) [e.x, e.z] = [e.x * c - e.z * s, e.z * c + e.x * s]
    this.privs.push({ e, due: DELAY + 0.04 }) // in step with the delayed battle it belongs to
  }

  emitPriv(e) {
    const { sim } = this
    const me = sim.player
    if (e.type === 'cash') {
      const victim = this.fighter(swapSlot(e.a, this.seat))
      if (victim) sim.emit('cash', victim, e.flag ? me : null, e.x, e.y, e.z, 0, 0, e.v, e.flag)
    } else if (e.type === 'multi') {
      this.director.multi = e.v
      if (e.v > 1) sim.emit('multi', null, null, 0, 0, 0, 0, 0, e.v)
    } else if (e.type === 'streak') sim.emit('streak', null, null, 0, 0, 0, 0, 0, e.v)
    else if (e.type === 'shield') sim.emit('shieldEnd', me, null, me.x, 1, me.z, 0, 0, 0, false, e.text)
    else if (e.type === 'weapon' && WEAPONS[e.text]) sim.emit('weapon', me, null, e.x, 1, e.z, 0, 0, 0, false, e.text)
    else if (e.type === 'bonus') sim.emit('bonus', me, null, e.x, 1, e.z, 0, 0, e.v, false, e.text)
    else if (e.type === 'quest' || e.type === 'chest') sim.emit(e.type, me, null, me.x, 1, me.z, 0, 0, e.v, false, e.text ?? '')
    else if (e.type === 'goal') sim.emit('goal', me, null, e.x, 1, e.z, 0, 0, e.v ?? ECONOMY.heroKill)
  }

  // One 60 Hz step of the own hero, with the same movement rules as offline.
  predict(dt) {
    const { sim } = this
    const me = sim.player
    sim.tick++
    sim.buildGrid()
    me.px = me.x
    me.pz = me.z
    me.py = me.y
    me.pyaw = me.yaw
    if (me.state === LIFE.DEAD || this.away) return
    const it = me.intent
    if (it.attack) this.room?.send('atk', { useFace: it.useFace, yaw: it.useFace ? it.faceYaw + this.turn() : this.turnYaw(it, me), mx: 0, mz: 0 })
    if (it.kick) this.room?.send('kick')
    const before = sim.eventCount
    sim.updateFighter(me, dt)
    // Only what is predicted is shown from here; the rest comes from the server.
    let n = before
    for (let i = before; i < sim.eventCount; i++) {
      if (!PREDICTED.has(sim.events[i].type)) continue
      const keep = sim.events[i]
      sim.events[i] = sim.events[n]
      sim.events[n++] = keep
    }
    sim.eventCount = n
    this.separate()
    collide(me, me.px, me.pz, sim.gates, sim.blocks, dt)
  }

  turn() {
    return (this.seat * TAU) / ROOM_SIZE
  }
  // Where an unaimed swing goes, in the server's frame.
  turnYaw(it, me) {
    return (Math.hypot(it.mx, it.mz) > 0.2 ? Math.atan2(it.mx, it.mz) : me.yaw) + this.turn()
  }

  // The own hero gives way to the others (the server moves them).
  separate() {
    const { sim } = this
    const me = sim.player
    if (me.state >= LIFE.DOWNED || me.y > 1.4) return
    for (const f of sim.fighters) {
      if (f === me || !f.active || f.state >= LIFE.DOWNED || f.y > 1.4) continue
      const min = BODY.radius + f.radius
      const dx = me.x - f.x
      const dz = me.z - f.z
      const d = Math.hypot(dx, dz)
      if (d >= min || d < 1e-3) continue
      const push = Math.min((min - d) * 0.5, 0.07)
      me.x += (dx / d) * push
      me.z += (dz / d) * push
    }
  }

  send(dt) {
    const me = this.sim.player
    const { room } = this
    if (!room || this.away) return
    const revive = me.intent.reviveId
    if (revive !== this.sent.revive) {
      this.sent.revive = revive
      room.send('rev', swapSlot(revive, this.seat))
    }
    if ((this.sendT += dt) < 1 / NET_RATE || me.state === LIFE.DEAD || me.uid < 0) return
    this.sendT %= 1 / NET_RATE
    // The server's frame: this client's world is turned so its base is base 0.
    const r = (v) => Math.round(v * 100) / 100
    const [x, z] = toServer(me.x, me.z, this.seat)
    const [vx, vz] = toServer(me.vx, me.vz, this.seat)
    room.send('p', [me.uid, r(x), r(me.y), r(z), r(me.yaw + this.turn()), r(vx), r(vz), r(me.vy), me.grounded ? 1 : 0])
  }

  // --- What the player does ------------------------------------------------------------------
  useGate() {
    if (this.sim.canUseGate(this.sim.player)) this.room?.send('gate')
  }
  // Base purchases: checked here only to answer at once; the server decides.
  evolve() {
    const no = checkEvolve(this.sim, 0)
    if (!no) this.room?.send('evolve')
    return no
  }
  buy(type) {
    const no = checkBuy(this.sim, 0, type)
    if (!no) this.room?.send('buy', type)
    return no
  }
  openChest() {
    this.room?.send('chest')
  }
  train(type) {
    const no = checkTrain(this.sim, 0, type)
    if (!no) this.room?.send('train', type)
    return no
  }
  assign(slot, type) {
    this.room?.send('assign', { slot, type })
    return ''
  }
  home() {
    const me = this.sim.player
    if (!me.standing) return
    this.holdSnap = performance.now() + 1500
    this.sim.sendHome(me)
    this.room?.send('home')
  }
  setAway(on) {
    if (this.away === on) return
    this.away = on
    this.room?.send('away', on)
    if (!on) this.heard = performance.now()
    if (!on && this.online && this.serverMe) {
      const me = this.sim.player
      me.x = me.px = this.serverMe.x
      me.z = me.pz = this.serverMe.z
      this.holdSnap = performance.now() + 500
    }
  }
  say(type, data) {
    this.room?.send(type, data)
  }
}
