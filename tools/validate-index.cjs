/**
 * Validate market-index.json against DSH's own plugin market validator.
 *
 * The validator is the authoritative rule set for index format 1: readers
 * and generators share it, so an index that passes here is one DSH can read.
 *
 * Run it with the DSH runtime so the validator package resolves:
 *   ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" tools/validate-index.cjs
 *
 * With a plain Node, pass the validator's package directory instead:
 *   node tools/validate-index.cjs <path-to-dsh-plugin-market-index>
 */
const fs = require('node:fs')
const path = require('node:path')

const repo = path.resolve(__dirname, '..')
const indexPath = path.join(repo, 'market-index.json')

function loadValidator() {
  // An explicit path wins, so the script works without the DSH runtime.
  const explicit = process.argv[2]
  if (explicit) {
    const dir = path.dirname(require.resolve(path.join(explicit, 'package.json')))
    return require(path.join(dir, 'lib', 'index.js'))
  }
  const root = process.env.DSH_INSTALL_DIR
  if (!root) {
    console.error('pass the dsh-plugin-market-index package directory as the first argument')
    process.exit(2)
  }
  const dir = path.dirname(require.resolve('@deepseek-ai/dsh-plugin-market-index/package.json', { paths: [root] }))
  return require(path.join(dir, 'lib', 'index.js'))
}

const { parseMarketIndex, marketInstallTarget, MarketIndexError } = loadValidator()

const raw = fs.readFileSync(indexPath, 'utf8')
let parsed
try {
  parsed = JSON.parse(raw)
} catch (error) {
  console.error('market-index.json is not valid JSON:', error.message)
  process.exit(1)
}

// The URL the index will be read from, so relative icon references resolve
// exactly as they will for a reader.
const INDEX_URL = 'https://raw.githubusercontent.com/halo1699/excalidraw-board/main/market-index.json'

let index
try {
  index = parseMarketIndex(parsed, INDEX_URL)
} catch (error) {
  if (error instanceof MarketIndexError) {
    console.error('index validation failed at', error.path + ':', error.reason)
  } else {
    console.error('index validation failed:', error.message)
  }
  process.exit(1)
}

console.log('market-index.json is valid format 1')
console.log('  title      :', JSON.stringify(index.title))
console.log('  plugins    :', index.plugins.length)
for (const plugin of index.plugins) {
  console.log(`  ${plugin.name}`)
  console.log(`    title     : ${JSON.stringify(plugin.title)}`)
  console.log(`    icon      : ${plugin.icon ?? '(none)'}`)
  console.log(`    category  : ${plugin.metadata.category ?? '(none)'}`)
  console.log(`    labels    : ${plugin.metadata.labels.join(', ') || '(none)'}`)
  console.log(`    versions  : ${plugin.versions.map((v) => v.version).join(', ')}`)
  for (const version of plugin.versions) {
    const target = marketInstallTarget(plugin.name, version)
    console.log(`      ${version.version} -> ${target.spec}`)
    console.log(`        engines.dsh = ${version.engines.dsh ?? '(any)'}`)
  }
}
