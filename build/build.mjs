/**
 * Build script: bundles the Excalidraw island (its own React + react-dom +
 * @excalidraw/excalidraw) into one IIFE, then assembles ../client.js from the
 * module-table shell + the island bundle.
 *
 * Cross-platform: install build dependencies first (`pnpm install` in this
 * directory, or `npm install`), then run `node build.mjs`. The esbuild binary
 * is invoked directly with inherited stdio so the sandbox's piped-helper
 * restriction does not apply.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const PKG_NAME = manifest.name
if (typeof PKG_NAME !== 'string' || !PKG_NAME) throw new Error('package.json has no name')
const outClient = path.join(root, 'client.js')
const EXC_VER = '0.18.0'
const CSS_CDN = `https://registry.npmmirror.com/@excalidraw/excalidraw/${EXC_VER}/files/dist/prod/`

// 1. Excalidraw stylesheet with font urls pointed at a public CDN (the DSH
//    package-asset route serves images only).
const cssSrc = path.join(here, 'node_modules', '@excalidraw', 'excalidraw', 'dist', 'prod', 'index.css')
const css = fs.readFileSync(cssSrc, 'utf8')
  .replace(/url\((["']?)\.\/fonts\//g, (_m, q) => `url(${q}${CSS_CDN}fonts/`)
fs.writeFileSync(path.join(here, 'excalidraw.css'), css, 'utf8')

// 2. Bundle the island via the esbuild CLI (no helper service).
const platformPackage = `@esbuild/${process.platform}-${process.arch}`
const binary = process.platform === 'win32'
  ? path.join(here, 'node_modules', ...platformPackage.split('/'), 'esbuild.exe')
  : path.join(here, 'node_modules', ...platformPackage.split('/'), 'bin', 'esbuild')
if (!fs.existsSync(binary)) {
  console.error(`esbuild binary not found at ${binary}`)
  console.error('Install the build dependencies first: run `pnpm install` (or `npm install`) in build/.')
  process.exit(1)
}
const islandOut = path.join(here, 'island.iife.js')
const args = [
  path.join(here, 'island.jsx'),
  '--bundle',
  `--outfile=${islandOut}`,
  '--format=iife',
  '--global-name=__EXC_ISLAND__',
  '--jsx=automatic',
  '--minify',
  '--target=es2020',
  '--loader:.css=text',
  '--define:process.env.NODE_ENV="production"',
  '--define:import.meta.url=undefined',
  '--log-level=warning',
]
const run = spawnSync(binary, args, { stdio: 'inherit', cwd: here })
if (run.status !== 0) {
  console.error('esbuild failed with status ' + run.status)
  process.exit(run.status ?? 1)
}
let island = fs.readFileSync(islandOut, 'utf8')
if (island.includes('import.meta')) {
  island = island.replace(/import\.meta\.url/g, 'void 0').replace(/import\.meta/g, 'void 0')
}
if (island.includes('import.meta')) throw new Error('import.meta survived post-processing')

// 3. Assemble client.js: one lazy factory holding shell + island. The module
//    id must equal the package name, so both are read from package.json.
//    The shell names its own package in a placeholder, so renaming the
//    package only requires rebuilding.
let shell = fs.readFileSync(path.join(here, 'shell.js'), 'utf8')
shell = shell.split("'__DSH_PACKAGE_NAME__'").join(JSON.stringify(PKG_NAME))
const client = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(PKG_NAME)},
  factory(require) {
    try {
      const module = { exports: {} };
      const exports = module.exports;
${island}
${shell}
      return module.exports;
    } catch (error) {
      try {
        fetch('/local/excalidraw/hello', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ok: false, stage: 'factory', error: String((error && error.message) || error) }),
        }).catch(() => {});
      } catch { /* diagnostics only */ }
      throw error;
    }
  },
});
`
fs.writeFileSync(outClient, client, 'utf8')
const mb = (Buffer.byteLength(client, 'utf8') / 1024 / 1024).toFixed(2)
console.log(`wrote ${outClient} (${mb} MiB)`)
