// The last release's game rules, taken from git, for the "there and back" save test
// (docs/updates/safe-updates.md, section 6). test/baselines/previous-release.json names the commit;
// move it on to each release once that release is committed. Without git or that commit (a shallow
// checkout) the test that needs it is skipped and says why.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const PREVIOUS = JSON.parse(readFileSync(new URL('./baselines/previous-release.json', import.meta.url), 'utf8'))

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 })

// { dir } with src/config.js, src/core/math.js and src/sim/* of that release, or { missing: reason }.
export function previousRules() {
  const { commit } = PREVIOUS
  let files
  try {
    files = git('ls-tree', '-r', '--name-only', commit, '--', 'src/sim', 'src/config.js', 'src/core/math.js').split('\n').filter(Boolean)
  } catch {
    return { missing: `git or commit ${commit} (release ${PREVIOUS.release}) is not available here` }
  }
  const dir = join(tmpdir(), `ragdoll-tycoon-${PREVIOUS.release}-${commit}`)
  for (const f of files) {
    const to = join(dir, f)
    if (existsSync(to)) continue
    mkdirSync(dirname(to), { recursive: true })
    writeFileSync(to, git('show', `${commit}:${f}`))
  }
  return { dir }
}

export const importPrevious = (dir, path) => import(pathToFileURL(join(dir, path)).href)
