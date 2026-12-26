// A fingerprint of the rules the page and the server share (src/sim, config.js, core/math.js). The
// version check only works if GAME_VERSION goes up whenever they change; test/safety.test.js holds
// this against test/baselines/shared-rules.json. After raising GAME_VERSION, record it again with
// `node test/fingerprint.js --record`.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GAME_VERSION } from '../src/sim/version.js'

const SRC = new URL('../src/', import.meta.url)
export const SHARED = ['config.js', 'core/math.js', ...readdirSync(new URL('sim/', SRC)).filter((f) => f.endsWith('.js')).sort().map((f) => `sim/${f}`)]

export function fingerprint() {
  const hash = createHash('sha256')
  for (const f of SHARED) hash.update(`${f}\n`).update(readFileSync(new URL(f, SRC), 'utf8').replace(/\r\n/g, '\n'))
  return hash.digest('hex')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes('--record')) {
  writeFileSync(new URL('./baselines/shared-rules.json', import.meta.url), `${JSON.stringify({ version: GAME_VERSION, sha256: fingerprint() }, null, 1)}\n`)
  console.log(`recorded the shared rules of version ${GAME_VERSION}`)
}
