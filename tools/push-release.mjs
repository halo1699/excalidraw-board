/**
 * Push the branch, the tag, and create the GitHub release.
 *
 * Usage:
 *   node tools/push-release.mjs <tag> <name> <notes-file>
 *
 * Reads GITHUB_TOKEN (or GH_TOKEN) from the environment. The token is used
 * for the HTTPS push via a temporary credential header and for the release
 * API call; it is never written to disk and never printed.
 */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..')

const [tag, name, notesFile] = process.argv.slice(2)
if (!tag || !name || !notesFile) {
  console.error('usage: node tools/push-release.mjs <tag> <name> <notes-file>')
  process.exit(2)
}

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
if (!token) {
  console.error('no GITHUB_TOKEN / GH_TOKEN in the environment')
  process.exit(2)
}

const PROXY = 'http://127.0.0.1:7897'
const REMOTE = 'https://github.com/halo1699/excalidraw-board.git'

// The push authenticates with an inline header instead of the user's
// credential store, so the token is never written to disk.
const basic = Buffer.from(`x-access-token:${token}`).toString('base64')

/**
 * Run git with the proxy and an inline credential so nothing is written to
 * the user's credential store.
 */
function git(args, extraEnv = {}) {
  const result = spawnSync('git', args, {
    cwd: repo,
    stdio: 'inherit',
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_CONFIG_COUNT: '3',
      GIT_CONFIG_KEY_0: 'http.https://github.com.proxy',
      GIT_CONFIG_VALUE_0: PROXY,
      GIT_CONFIG_KEY_1: 'credential.helper',
      GIT_CONFIG_VALUE_1: '',
      GIT_CONFIG_KEY_2: 'http.https://github.com.extraHeader',
      GIT_CONFIG_VALUE_2: `AUTHORIZATION: basic ${basic}`,
      ...extraEnv,
    },
  })
  if (result.status !== 0) {
    console.error('git failed:', args.join(' '), 'status', result.status)
    process.exit(result.status ?? 1)
  }
}

console.log('== pushing branch ==')
git(['push', REMOTE, 'main'])

console.log('== pushing tag ==')
git(['push', REMOTE, tag])

console.log('== creating release ==')
const body = fs.readFileSync(path.resolve(repo, notesFile), 'utf8')
const apiHeaders = {
  authorization: `Bearer ${token}`,
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'content-type': 'application/json',
  'user-agent': 'dsh-excalidraw-release',
}
const api = 'https://api.github.com/repos/halo1699/excalidraw-board'

// A release for this tag may already exist; update it instead of failing.
const existing = await (
  await fetch(`${api}/releases/tags/${encodeURIComponent(tag)}`, { headers: apiHeaders })
).json()

let res
if (existing && existing.id) {
  console.log('  release exists, updating:', existing.html_url)
  res = await fetch(`${api}/releases/${existing.id}`, {
    method: 'PATCH',
    headers: apiHeaders,
    body: JSON.stringify({ tag_name: tag, name, body, draft: false, prerelease: false }),
  })
} else {
  res = await fetch(`${api}/releases`, {
    method: 'POST',
    headers: apiHeaders,
    body: JSON.stringify({
      tag_name: tag,
      name,
      body,
      draft: false,
      prerelease: false,
    }),
  })
}

const text = await res.text()
if (!res.ok) {
  console.error('release failed:', res.status)
  try {
    const j = JSON.parse(text)
    console.error('message:', j.message)
  } catch {
    console.error(text.slice(0, 600))
  }
  process.exit(1)
}
const release = JSON.parse(text)
console.log('release:', release.html_url)
console.log('tag:', release.tag_name, 'draft:', release.draft, 'prerelease:', release.prerelease)
