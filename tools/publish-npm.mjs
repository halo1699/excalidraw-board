/**
 * Publish the package to npm with a token from the environment.
 *
 * The token is passed to npm through NPM_CONFIG_USERCONFIG, so it never
 * lands in the repository's .npmrc, in a shell history, or in a file.
 *
 * Usage:
 *   NPM_TOKEN=<token> node tools/publish-npm.mjs [--tag next]
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..')

const token = process.env.NPM_TOKEN
if (!token) {
  console.error('no NPM_TOKEN in the environment')
  process.exit(2)
}

const tagIndex = process.argv.indexOf('--tag')
const tag = tagIndex === -1 ? 'latest' : process.argv[tagIndex + 1]

// A temporary userconfig holds the token and the workspace cache, so the
// repository's own .npmrc never needs one.
const userConfig = path.join(os.tmpdir(), `dsh-npmrc-${process.pid}.ini`)
fs.writeFileSync(
  userConfig,
  [
    `cache=${path.resolve(repo, '..', '.npm-cache').replace(/\\/g, '/')}`,
    'registry=https://registry.npmjs.org/',
    `//registry.npmjs.org/:_authToken=${token}`,
    '',
  ].join('\n'),
  'utf8',
)

try {
  const args = ['publish']
  if (tag !== 'latest') args.push('--tag', tag)
  const result = spawnSync('npm', args, {
    cwd: repo,
    stdio: 'inherit',
    env: {
      ...process.env,
      NPM_CONFIG_USERCONFIG: userConfig,
      NPM_CONFIG_CACHE: path.resolve(repo, '..', '.npm-cache'),
    },
  })
  process.exit(result.status ?? 1)
} finally {
  fs.rmSync(userConfig, { force: true })
}
