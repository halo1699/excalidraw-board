/**
 * Generate the plugin market index for this repository.
 *
 * The index is a single JSON document in format 1, read by DSH's
 * `pluginMarket` service (the Discover tab and the `plugin_market` tool).
 * Every version is pinned to a Git commit, so an installation is exact and
 * reproducible.
 *
 * Usage:
 *   node tools/generate-index.mjs [--out <file>] [--check]
 *
 * `--check` validates the committed index against this generator instead of
 * writing it, and fails when the two differ. Run it in CI so the published
 * index never drifts from the tags it describes.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..')

const OUT = path.join(repo, 'market-index.json')
const INDEX_URL = 'https://raw.githubusercontent.com/halo1699/excalidraw-board/main/market-index.json'

/** The repository's own address, as the format requires a canonical https URL. */
const REPO_URL = 'https://github.com/halo1699/excalidraw-board.git'

/** The registry that serves the published package. */
const NPM_REGISTRY = 'https://registry.npmjs.org/'

/**
 * The released versions, newest first.
 *
 * A version lists both install sources. The npm source is what a reader
 * installs by default: a registry copy is the only one DSH can list
 * versions for and update in place, because a Git URL names no versions.
 * The Git source pins the same version to the commit its tag points at,
 * for readers who prefer the repository and for a registry that cannot
 * serve the package.
 */
const RELEASES = [
  {
    version: '1.3.0',
    commit: '5d06ba657085873017799ff4984f173928bc456e',
    publishTimestamp: 1796296000,
    npm: true,
  },
  {
    version: '1.2.1',
    commit: '1b8ff9aa873f95a97ef6bfced09c38fa394ab6f2',
    publishTimestamp: 1796276727, // the npm publication of 1.2.1
    npm: true,
  },
  {
    version: '1.2.0',
    commit: '94389acf8dad55b6643e3bf18495e0ee8f127e9a',
    publishTimestamp: 1796263190, // the v1.2.0 release
    npm: true,
  },
  {
    version: '1.1.0',
    commit: '62820cf52be873e74289c0c8bed1a282ee57e603',
    publishTimestamp: 1796226499, // the v1.1.0 tag
    npm: false,
  },
]

/** The versions of DSH this plugin runs on. */
const DSH_RANGE = '>=0.2.2-rc.5 <1.0.0'

const EN_DESCRIPTION =
  'Adds an Excalidraw whiteboard as a global panel: click the Whiteboard icon in the sidebar panel list to open it. ' +
  'The panel aggregates .excalidraw files from every DSH workspace and live session directory, grouped by workspace ' +
  'and shown as a collapsible folder tree, with search, create, delete and autosave; the theme and locale follow DSH ' +
  'live, and the last opened drawing is restored. New drawings go to the current workspace\'s excalidraw folder, and ' +
  'the create dialog can target another workspace. The same files are managed by the excalidraw agent tool ' +
  '(list, read, save, create, delete, rename; prefer ids to address a drawing). Editor fonts load from a public CDN on ' +
  'first use; without network the editor falls back to system fonts. Turning the plugin off removes the panel and the ' +
  'tool; the drawing files stay in the workspaces. Install it from npm as @halo1699/excalidraw-board, which lets DSH ' +
  'check for and install newer versions.'

const ZH_DESCRIPTION =
  '把 Excalidraw 白板加为全局面板：点击侧边栏面板列表里的「白板」图标即可打开。' +
  '画板自动汇总所有 DSH 工作区与当前会话目录中的 .excalidraw 文件，按工作区分组并以可折叠的文件夹树展示，' +
  '支持搜索、新建、删除和自动保存；主题与语言跟随 DSH 实时切换，会记住上次打开的画板。' +
  '新建的画板默认保存到当前工作区的 excalidraw 文件夹，也可在新建时选择其他工作区。' +
  '同一批文件也可以用 excalidraw 工具管理（list、read、save、create、delete、rename；推荐用 id 定位画板）。' +
  '编辑器字体首次使用时从公共 CDN 加载，离线时回退到系统字体。' +
  '关闭插件只移除面板和工具，画板文件仍保留在工作区。' +
  '推荐通过 npm 以 @halo1699/excalidraw-board 安装，这样 DSH 可以检查并安装更新版本。'

const index = {
  format: 1,
  title: {
    en: 'Excalidraw whiteboard for DeepSeek Harness',
    'zh-cn': 'DeepSeek Harness 的 Excalidraw 白板',
  },
  description: {
    en: 'Plugins published by halo1699 for the DeepSeek Harness plugin market.',
    'zh-cn': 'halo1699 为 DeepSeek Harness 插件市场发布的插件。',
  },
  metadata: {
    categories: {
      whiteboard: {
        title: {
          en: 'Whiteboard',
          'zh-cn': '白板',
        },
      },
    },
    labels: {
      excalidraw: {
        title: {
          en: 'Excalidraw',
          'zh-cn': 'Excalidraw',
        },
      },
    },
    sortKeys: {},
  },
  plugins: [
    {
      name: '@halo1699/excalidraw-board',
      title: {
        en: 'Excalidraw whiteboard',
        'zh-cn': 'Excalidraw 白板',
      },
      description: {
        en: EN_DESCRIPTION,
        'zh-cn': ZH_DESCRIPTION,
      },
      icon: 'https://raw.githubusercontent.com/halo1699/excalidraw-board/main/icon.svg',
      author: 'halo1699',
      homepage: 'https://github.com/halo1699/excalidraw-board',
      repository: {
        url: 'https://github.com/halo1699/excalidraw-board',
      },
      metadata: {
        category: 'whiteboard',
        keywords: [
          'excalidraw',
          'whiteboard',
          'canvas',
          'diagram',
          'drawing',
          'sketch',
          'dsh',
          'dsh-plugin',
        ],
        labels: ['excalidraw'],
        sortKeys: {},
      },
      versions: RELEASES.map((release) => ({
        version: release.version,
        publishTimestamp: release.publishTimestamp,
        source: release.npm
          ? { type: 'npm', registry: NPM_REGISTRY }
          : { type: 'git', url: REPO_URL, commit: release.commit },
        engines: {
          dsh: DSH_RANGE,
        },
      })),
    },
  ],
}

const json = JSON.stringify(index, null, 2) + '\n'

if (process.argv.includes('--check')) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''
  if (current !== json) {
    console.error('market-index.json is out of date; run: node tools/generate-index.mjs')
    process.exit(1)
  }
  console.log('market-index.json is up to date')
} else {
  fs.writeFileSync(OUT, json, 'utf8')
  console.log('wrote', OUT)
}

// Verify each pinned commit exists in this repository, so a typo cannot
// publish an index that installs nothing.
//
// Git is not spawned here: this script may run in a sandbox that refuses a
// child process with captured output. The commit is confirmed by reading the
// loose object or the pack index directly, which needs no subprocess.
function commitExists(sha) {
  const gitDir = path.join(repo, '.git')
  const loose = path.join(gitDir, 'objects', sha.slice(0, 2), sha.slice(2))
  if (fs.existsSync(loose)) return true

  // A packed object: a v2 pack index lists 20-byte object ids after its
  // header and the 256-entry fanout table.
  const packDir = path.join(gitDir, 'objects', 'pack')
  if (!fs.existsSync(packDir)) return false
  for (const name of fs.readdirSync(packDir)) {
    if (!name.endsWith('.idx')) continue
    const data = fs.readFileSync(path.join(packDir, name))
    if (data.length < 8 + 256 * 4) continue
    if (data.readUInt32BE(0) !== 0xff744f63) continue // "PACK" magic, v2
    const count = data.readUInt32BE(8 + 255 * 4)
    let offset = 8 + 256 * 4
    for (let index = 0; index < count; index += 1) {
      if (offset + 20 > data.length) break
      if (data.toString('hex', offset, offset + 20) === sha) return true
      offset += 20
    }
  }
  return false
}

for (const release of RELEASES) {
  if (!commitExists(release.commit)) {
    console.error('commit not found in this repository:', release.commit)
    process.exit(1)
  }
}
console.log(`verified ${String(RELEASES.length)} pinned commits`)
