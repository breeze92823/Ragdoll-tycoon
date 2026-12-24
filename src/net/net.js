// Finding and joining a server room. Bloxity hosting has no fixed socket address: the matchmaker
// picks a pod and each endpoint is pinned to it, so a new Client is made for every resolve.
import { Client } from '@colyseus/sdk'
import { canResolveServer, launchRoomId, locateRoom, resolveServerEndpoint } from '../bloxity.js'
import { DEV_MODE, SERVER_URL } from '../config.js'
import { ROOM_NAME } from '../sim/protocol.js'

const LOCAL = 'ws://localhost:2567'
export const serverUrl = () => SERVER_URL || (DEV_MODE || (import.meta.env.DEV && !canResolveServer()) ? LOCAL : '')
export const hasServer = () => !!(serverUrl() || canResolveServer())

const query = () => new URLSearchParams(location.search)
let launchRoom = launchRoomId()
let instant = query().get('instantMultiplayer') === 'true'
// Opened from an invite or to play with friends: join at once, tutorial or not.
export const wantsRoomNow = () => !!(launchRoom || instant)

// The invited room is tried once; then normal matchmaking.
async function joinLaunch(options) {
  const id = launchRoom
  launchRoom = ''
  if (!id) return null
  try {
    const url = serverUrl()
    if (url) return { room: await new Client(url).joinById(id.split('~').pop(), options), relay: '' }
    const at = await locateRoom(id)
    if (at) return { room: await new Client(at.endpoint).joinById(at.roomId, options), relay: at.relayRoomId }
  } catch (err) {
    console.info('[net] the invited room is gone or full; matchmaking instead', err?.message ?? err)
  }
  return null
}

// { room, relay }; throws when no server can be reached.
export async function joinRoom(options, userId) {
  const launched = await joinLaunch(options)
  if (launched) return launched
  const fresh = instant
  instant = false
  let url = serverUrl()
  let relay = ''
  if (!url) ({ endpoint: url, relayRoomId: relay } = await resolveServerEndpoint(userId))
  const client = new Client(url)
  const room = fresh ? await client.create(ROOM_NAME, { ...options, private: true }) : await client.joinOrCreate(ROOM_NAME, options)
  return { room, relay }
}
