/**
 * Create a GitHub release from a tag.
 *
 * Usage:
 *   node make-release.mjs <tag> <name> <notes-file> [target-commitish]
 *
 * The token is read from GITHUB_TOKEN or GH_TOKEN. Nothing is printed except
 * the release URL; the token is never echoed.
 */
import fs from 'node:fs'

const [tag, name, notesFile, commitish] = process.argv.slice(2)
if (!tag || !name || !notesFile) {
  console.error('usage: node make-release.mjs <tag> <name> <notes-file> [commitish]')
  process.exit(2)
}

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
if (!token) {
  console.error('no GITHUB_TOKEN / GH_TOKEN in the environment')
  process.exit(2)
}

const OWNER = 'halo1699'
const REPO = 'excalidraw-board'
const base = `https://api.github.com/repos/${OWNER}/${REPO}`

const headers = {
  authorization: `Bearer ${token}`,
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'user-agent': 'dsh-excalidraw-release',
}

const body = fs.readFileSync(notesFile, 'utf8')

const payload = {
  tag_name: tag,
  name,
  body,
  draft: false,
  prerelease: false,
}
if (commitish) payload.target_commitish = commitish

const res = await fetch(`${base}/releases`, {
  method: 'POST',
  headers: { ...headers, 'content-type': 'application/json' },
  body: JSON.stringify(payload),
})

const text = await res.text()
if (!res.ok) {
  console.error('release failed:', res.status)
  try {
    const j = JSON.parse(text)
    console.error('message:', j.message)
    if (j.errors) console.error('errors:', JSON.stringify(j.errors))
  } catch {
    console.error(text.slice(0, 800))
  }
  process.exit(1)
}

const release = JSON.parse(text)
console.log('created release:', release.html_url)
console.log('id:', release.id, 'tag:', release.tag_name, 'draft:', release.draft)
