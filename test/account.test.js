// Telling Bloxity's guests from signed-in players: a guest has an account and a token as well.
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { accountKind } from '../src/bloxity.js'

const USER = { _id: 'a1', username: 'Comet42' }
const portal = (getInventory) => (globalThis.window = { Legion: { SDK: { avatar: { getInventory } } } })
afterEach(() => delete globalThis.window)

test('an account is a guest or signed in as Bloxity says', async () => {
  portal(async () => ({ signedIn: false, gems: 0, items: [] }))
  assert.equal(await accountKind(USER), 'guest')
  portal(async () => ({ signedIn: true, gems: 5, items: [] }))
  assert.equal(await accountKind(USER), 'signed_in')
})

test('without an account nobody is asked', async () => {
  portal(() => assert.fail('asked'))
  assert.equal(await accountKind(null), 'guest')
  assert.equal(await accountKind({ ...USER, isGuest: true }), 'guest')
})

test('no answer, a late one or an error is "unknown", never a guess', async () => {
  portal(() => new Promise(() => {}))
  assert.equal(await accountKind(USER, 20), 'unknown')
  portal(async () => { throw new Error('offline') })
  assert.equal(await accountKind(USER), 'unknown')
  portal(async () => ({}))
  assert.equal(await accountKind(USER), 'unknown')
  portal(undefined)
  assert.equal(await accountKind(USER), 'unknown')
  delete globalThis.window
  assert.equal(await accountKind(USER), 'unknown')
})
