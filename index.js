/**
 * Host half of the Excalidraw whiteboard plugin.
 *
 * One drawing index backs two callers: the web route the whiteboard panel
 * fetches, and the `excalidraw` agent tool. Drawings are standard
 * `.excalidraw` JSON files discovered in every DSH workspace (the durable
 * workspace registry), every live session directory, and an optional
 * configured storage directory. Each drawing is addressed by a stable id
 * derived from its absolute path, so both callers see the same board.
 *
 * Layout inside a workspace: files are created in `<workspace>/excalidraw`
 * by default (`config.subdir`), but any `.excalidraw` file already present
 * anywhere in a workspace is listed and editable.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

/**
 * This package's own name, read from its manifest. The client module table
 * keys rows by package name, so the diagnostic route must ask for the name
 * this build was published under.
 */
const PACKAGE_NAME = JSON.parse(
  fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'package.json'), 'utf8'),
).name

const ROUTE_PREFIX = '/local/excalidraw'
const EXT = '.excalidraw'
const MAX_BODY = 64 * 1024 * 1024
const MAX_DEPTH = 6
const MAX_ENTRIES = 20000
const DEFAULT_CACHE_MS = 2000
const DEFAULT_SUBDIR = 'excalidraw'
const ILLEGAL_NAME = /[<>:"/\\|?*\u0000-\u001f]/
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', '.dsh', '.cache', '.venv', 'venv',
  '__pycache__', 'dist', 'build', 'out', 'coverage', '$recycle.bin',
  'system volume information', 'appdata',
])

/** Latest client-half handshake, reported by the panel bundle at load. */
const clientState = { hello: null }

/** Bounded per-root-set index cache; agent and panel scopes do not thrash. */
const indexCache = new Map()
const INDEX_CACHE_ENTRIES = 4

/** Error carrying an HTTP status and stable code to the panel. */
class HttpError extends Error {
  constructor(message, status = 400, code = 'bad-request') {
    super(message)
    this.status = status
    this.code = code
  }
}

function notFoundError(message) {
  return new HttpError(message, 404, 'not-found')
}

function conflictError(message) {
  return new HttpError(message, 409, 'conflict')
}

function digest(value) {
  return crypto.createHash('sha1').update(String(value)).digest('hex')
}

function idOfPath(abs) {
  return 'draw-' + digest(abs.toLowerCase()).slice(0, 16)
}

function idOfRoot(abs) {
  return 'root-' + digest(abs.toLowerCase()).slice(0, 12)
}

function normalizeName(raw) {
  if (typeof raw !== 'string') throw new Error('name is required')
  let base = raw.trim()
  if (base.toLowerCase().endsWith(EXT)) base = base.slice(0, -EXT.length)
  base = base.replace(/[. ]+$/g, '')
  if (!base) throw new Error('invalid drawing name: ' + JSON.stringify(raw))
  if (base.length > 80) throw new Error('drawing name is longer than 80 characters')
  if (ILLEGAL_NAME.test(base) || base === '.' || base === '..' || base.startsWith('.')) {
    throw new Error('invalid drawing name: ' + JSON.stringify(raw)
      + ' (letters, digits, CJK, spaces and common punctuation; no path separators)')
  }
  return base + EXT
}

function normalizeSubdir(raw) {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return DEFAULT_SUBDIR
  const segments = text.split(/[\\/]+/).filter(Boolean)
  if (segments.length > 4) throw new Error('subdirectory is too deep')
  for (const segment of segments) {
    if (segment === '.' || segment === '..' || segment.startsWith('.')
      || ILLEGAL_NAME.test(segment) || segment.length > 40) {
      throw new Error('invalid subdirectory: ' + JSON.stringify(raw))
    }
  }
  return segments.join(path.sep)
}

function isContained(root, target) {
  const rel = path.relative(path.resolve(root), path.resolve(target))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function entryPath(entry) {
  return path.join(entry.rootPath, ...String(entry.relPath).split('/'))
}

function publicEntry(entry) {
  return {
    id: entry.id,
    name: entry.name,
    fileName: entry.fileName,
    relPath: entry.relPath,
    dir: entry.dir,
    size: entry.size,
    mtimeMs: entry.mtimeMs,
    rootId: entry.rootId,
    rootTitle: entry.rootTitle,
    rootPath: entry.rootPath,
    kind: entry.kind,
  }
}

/**
 * Collect the storage roots this Host can see, strongest identity first:
 * durable workspaces, live session directories not covered by a workspace,
 * the configured storage directory, then the Harness default directory.
 */
function collectRoots(ctx, config) {
  const roots = []
  const byKey = new Map()

  const add = (dir, meta) => {
    if (typeof dir !== 'string' || !dir.trim()) return
    let abs
    try {
      abs = path.resolve(dir)
    } catch {
      return
    }
    let stat = null
    try {
      stat = fs.statSync(abs)
    } catch {
      stat = null
    }
    if (meta.create && !stat) {
      try {
        fs.mkdirSync(abs, { recursive: true })
        stat = fs.statSync(abs)
      } catch {
        stat = null
      }
    }
    if (!stat || !stat.isDirectory()) return
    const key = abs.toLowerCase()
    const existing = byKey.get(key)
    if (existing) {
      if (!existing.title && meta.title) existing.title = meta.title
      if (meta.kind === 'workspace' && !existing.workspaceId) {
        existing.kind = 'workspace'
        existing.workspaceId = meta.workspaceId
        existing.title = meta.title || existing.title
      }
      return
    }
    const root = {
      id: idOfRoot(abs),
      path: abs,
      title: meta.title || path.basename(abs) || abs,
      kind: meta.kind || 'custom',
      workspaceId: meta.workspaceId,
      sessionId: meta.sessionId,
    }
    byKey.set(key, root)
    roots.push(root)
  }

  const registry = ctx.get('workspaceRegistry')
  if (registry && typeof registry.list === 'function') {
    let workspaces = []
    try {
      workspaces = registry.list()
    } catch {
      workspaces = []
    }
    for (const workspace of workspaces) {
      if (!workspace || !workspace.path) continue
      add(workspace.path, {
        kind: 'workspace',
        title: workspace.title || path.basename(workspace.path),
        workspaceId: String(workspace.id || ''),
      })
    }
  }

  const workingDirectory = ctx.get('workingDirectory')
  const readSessionDir = (agent) => {
    if (!workingDirectory || !agent || !agent.session) return null
    try {
      const dir = workingDirectory.get(agent.session)
      return typeof dir === 'string' && dir ? dir : null
    } catch {
      return null
    }
  }

  const agents = ctx.get('agents')
  let liveAgents = []
  try {
    liveAgents = agents && typeof agents.list === 'function' ? agents.list() : []
  } catch {
    liveAgents = []
  }
  for (const agent of liveAgents) {
    const dir = readSessionDir(agent)
    if (!dir) continue
    if (roots.some((root) => isInside(root.path, dir) || root.path.toLowerCase() === path.resolve(dir).toLowerCase())) {
      continue
    }
    add(dir, {
      kind: 'session',
      title: path.basename(dir) || dir,
      sessionId: agent.session && agent.session.id ? String(agent.session.id) : undefined,
    })
  }

  const configured = config && typeof config.storageDir === 'string' ? config.storageDir.trim() : ''
  if (configured) {
    add(configured, { kind: 'custom', title: path.basename(configured) || configured, create: true })
  }

  if (roots.length === 0) {
    const fallback = (workingDirectory && workingDirectory.defaultDirectory) || process.cwd()
    add(fallback, { kind: 'default', title: path.basename(fallback) || fallback, create: true })
  }

  return roots
}

function primaryRootOf(ctx, roots, agent, configured) {
  const workingDirectory = ctx.get('workingDirectory')
  let dir = null
  if (workingDirectory && agent && agent.session) {
    try {
      dir = workingDirectory.get(agent.session)
    } catch {
      dir = null
    }
  }
  if (dir) {
    const exact = roots.find((root) => root.path.toLowerCase() === path.resolve(dir).toLowerCase())
    if (exact) return exact
    const covering = roots.find((root) => isContained(root.path, dir))
    if (covering) return covering
  }
  if (configured) {
    const match = roots.find((root) => root.path.toLowerCase() === path.resolve(configured).toLowerCase())
    if (match) return match
  }
  const workspace = roots.find((root) => root.kind === 'workspace')
  return workspace || roots[0] || null
}

function walkWorkspace(root) {
  const files = []
  const stack = [{ dir: root.path, depth: 0 }]
  let visited = 0
  while (stack.length) {
    const current = stack.pop()
    let entries
    try {
      entries = fs.readdirSync(current.dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (++visited > MAX_ENTRIES) return files
      const name = entry.name
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        if (current.depth >= MAX_DEPTH) continue
        if (name.startsWith('.') || SKIP_DIRS.has(name.toLowerCase())) continue
        stack.push({ dir: path.join(current.dir, name), depth: current.depth + 1 })
        continue
      }
      if (!entry.isFile() || !name.toLowerCase().endsWith(EXT)) continue
      const abs = path.join(current.dir, name)
      let stat
      try {
        stat = fs.statSync(abs)
      } catch {
        continue
      }
      files.push({ abs, fileName: name, size: stat.size, mtimeMs: Math.round(stat.mtimeMs) })
    }
  }
  return files
}

function buildIndex(ctx, config, options) {
  const force = Boolean(options && options.refresh)
  const roots = collectRoots(ctx, config)
  const agent = options && options.agent
  const agentKey = agent && agent.session && agent.session.id ? String(agent.session.id) : ''
  const rootKey = roots.map((root) => root.path.toLowerCase()).join('|') + '|primary:' + agentKey
  const cacheMs = Number.isFinite(config && config.cacheMs) ? Number(config.cacheMs) : DEFAULT_CACHE_MS
  const cached = indexCache.get(rootKey)
  if (!force && cached && Date.now() - cached.at < cacheMs) {
    return cached.index
  }

  const startedAt = Date.now()
  const drawings = []
  const byPath = new Map()
  for (const root of roots) {
    for (const file of walkWorkspace(root)) {
      const key = file.abs.toLowerCase()
      const relPath = path.relative(root.path, file.abs).split(path.sep).join('/')
      const entry = {
        id: idOfPath(file.abs),
        name: file.fileName.slice(0, -EXT.length),
        fileName: file.fileName,
        relPath,
        dir: relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : '',
        size: file.size,
        mtimeMs: file.mtimeMs,
        rootId: root.id,
        rootTitle: root.title,
        rootPath: root.path,
        kind: root.kind,
      }
      const previous = byPath.get(key)
      // Overlapping roots are possible (a custom directory inside a
      // workspace): keep the most specific root's attribution.
      if (!previous || entry.rootPath.length > previous.rootPath.length) {
        byPath.set(key, entry)
      }
    }
  }
  for (const entry of byPath.values()) drawings.push(entry)
  drawings.sort((a, b) => b.mtimeMs - a.mtimeMs)

  const projections = roots.map((root) => {
    const owned = drawings.filter((drawing) => drawing.rootId === root.id)
    return {
      ...root,
      drawingCount: owned.length,
      lastModified: owned.length ? owned[0].mtimeMs : 0,
    }
  })
  const primaryRoot = primaryRootOf(ctx, roots, options && options.agent, config && config.storageDir)
  const index = {
    drawings,
    roots: projections,
    primaryRootId: primaryRoot ? primaryRoot.id : null,
    configuredStorageDir: config && typeof config.storageDir === 'string' ? config.storageDir : '',
    defaultSubdir: normalizeSubdir(config && config.subdir),
    generatedAt: Date.now(),
    scanMs: Date.now() - startedAt,
  }
  indexCache.set(rootKey, { at: Date.now(), index })
  while (indexCache.size > INDEX_CACHE_ENTRIES) {
    const oldest = indexCache.keys().next().value
    indexCache.delete(oldest)
  }
  return index
}

function invalidateCache() {
  indexCache.clear()
}

function findById(index, id) {
  const value = String(id || '').trim()
  if (!value) return null
  return index.drawings.find((drawing) => drawing.id === value) || null
}

function matchesName(index, raw) {
  const fileName = normalizeName(raw)
  return index.drawings.filter((drawing) => drawing.fileName.toLowerCase() === fileName.toLowerCase())
}

function ambiguousError(fileName, matches) {
  const where = matches.map((match) => `${match.rootTitle}/${match.relPath}`).join(', ')
  return new Error(`drawing name is ambiguous: ${fileName} exists in ${where}; pass its id instead`)
}

function resolveEntry(index, { id, name }) {
  if (id) {
    const entry = findById(index, id)
    if (!entry) throw notFoundError('drawing not found: ' + id)
    return entry
  }
  if (!name) throw new Error('id or name is required')
  const matches = matchesName(index, name)
  if (matches.length === 0) throw notFoundError('drawing not found: ' + normalizeName(name))
  if (matches.length > 1) throw ambiguousError(normalizeName(name), matches)
  return matches[0]
}

function rootFromSpec(index, spec, fallback) {
  if (!spec) {
    if (fallback) return fallback
    const byId = index.roots.find((root) => root.id === index.primaryRootId)
    if (byId) return byId
    if (!index.roots.length) throw new Error('no workspace directory is available')
    return index.roots[0]
  }
  const value = String(spec).trim()
  const direct = index.roots.find((root) => root.id === value)
  if (direct) return direct
  const byPath = index.roots.find((root) => root.path.toLowerCase() === path.resolve(value).toLowerCase())
  if (byPath) return byPath
  const byTitle = index.roots.filter((root) => root.title === value)
  if (byTitle.length === 1) return byTitle[0]
  throw new Error('workspace not found: ' + value)
}

function readDocument(entry) {
  let text
  try {
    text = fs.readFileSync(entryPath(entry), 'utf8')
  } catch {
    throw notFoundError('drawing not found on disk: ' + entry.relPath)
  }
  let content
  try {
    content = JSON.parse(text)
  } catch {
    throw new Error('drawing file is not valid JSON: ' + entry.relPath)
  }
  return {
    ...publicEntry(entry),
    content,
  }
}

function normalizeContent(content) {
  let doc = content
  if (typeof doc === 'string') {
    try {
      doc = JSON.parse(doc)
    } catch {
      throw new Error('content must be a drawing document object (or a JSON string of one)')
    }
  }
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error('content must be a drawing document object (or a JSON string of one)')
  }
  return {
    type: 'excalidraw',
    version: 2,
    elements: Array.isArray(doc.elements) ? doc.elements : [],
    appState: doc.appState && typeof doc.appState === 'object' ? doc.appState : {},
    files: doc.files && typeof doc.files === 'object' ? doc.files : {},
  }
}

function writeDocument(entry, content, options) {
  const abs = entryPath(entry)
  if (!isContained(entry.rootPath, abs)) throw new Error('refusing to write outside the workspace')
  const baseMtime = options && Number.isFinite(options.baseMtime) ? Number(options.baseMtime) : null
  if (baseMtime !== null && !(options && options.force) && fs.existsSync(abs)) {
    const current = Math.round(fs.statSync(abs).mtimeMs)
    if (current !== Math.round(baseMtime)) {
      throw conflictError('drawing changed on disk since it was opened')
    }
  }
  const normalized = normalizeContent(content)
  const tmp = `${abs}.${process.pid}.${Date.now()}.tmp`
  try {
    fs.writeFileSync(tmp, JSON.stringify(normalized, null, 2), 'utf8')
    fs.renameSync(tmp, abs)
  } catch (error) {
    try {
      fs.unlinkSync(tmp)
    } catch { /* temp file may not exist */ }
    throw error
  }
  const stat = fs.statSync(abs)
  entry.size = stat.size
  entry.mtimeMs = Math.round(stat.mtimeMs)
  invalidateCache()
  return publicEntry(entry)
}

function newEntry(root, subdir, fileName) {
  const targetDir = path.join(root.path, subdir)
  if (!isContained(root.path, targetDir)) throw new Error('refusing to create outside the workspace')
  const abs = path.join(targetDir, fileName)
  if (!isContained(root.path, abs)) throw new Error('refusing to create outside the workspace')
  fs.mkdirSync(targetDir, { recursive: true })
  return {
    id: idOfPath(abs),
    name: fileName.slice(0, -EXT.length),
    fileName,
    relPath: path.relative(root.path, abs).split(path.sep).join('/'),
    dir: subdir.split(path.sep).join('/'),
    size: 0,
    mtimeMs: 0,
    rootId: root.id,
    rootTitle: root.title,
    rootPath: root.path,
    kind: root.kind,
  }
}

function createDocument(index, root, options) {
  const subdir = normalizeSubdir(options && options.dir !== undefined ? options.dir : index.defaultSubdir)
  const fileName = normalizeName(options && options.name)
  const entry = newEntry(root, subdir, fileName)
  if (fs.existsSync(entryPath(entry))) {
    throw new Error('drawing already exists: ' + entry.relPath)
  }
  return writeDocument(entry, { elements: [], appState: {}, files: {} })
}

function deleteDocument(entry) {
  const abs = entryPath(entry)
  if (!isContained(entry.rootPath, abs)) throw new Error('refusing to delete outside the workspace')
  if (!fs.existsSync(abs)) throw new Error('drawing not found: ' + entry.relPath)
  fs.rmSync(abs)
  invalidateCache()
  return { ok: true, id: entry.id, name: entry.fileName, rootTitle: entry.rootTitle }
}

function renameDocument(entry, to) {
  const fileName = normalizeName(to)
  const source = entryPath(entry)
  const target = path.join(path.dirname(source), fileName)
  if (!isContained(entry.rootPath, target)) throw new Error('refusing to rename outside the workspace')
  if (target.toLowerCase() !== source.toLowerCase() && fs.existsSync(target)) {
    throw new Error('drawing already exists: ' + fileName)
  }
  fs.renameSync(source, target)
  invalidateCache()
  return {
    ok: true,
    from: entry.id,
    id: idOfPath(target),
    name: fileName,
    rootTitle: entry.rootTitle,
  }
}

function saveByName(index, name, content, options) {
  const matches = matchesName(index, name)
  if (matches.length > 1) throw ambiguousError(normalizeName(name), matches)
  if (matches.length === 1) return writeDocument(matches[0], content)
  const root = rootFromSpec(index, options && options.root, null)
  const subdir = normalizeSubdir(options && options.dir !== undefined ? options.dir : index.defaultSubdir)
  const fileName = normalizeName(name)
  const entry = newEntry(root, subdir, fileName)
  if (fs.existsSync(entryPath(entry))) throw new Error('drawing already exists: ' + entry.relPath)
  return writeDocument(entry, content)
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new Error('request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      if (!text) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(new Error('request body is not valid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function allowedOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    // 'null' covers the Desktop file:// shell's fetch bridge.
    return parsed.host === req.headers.host || origin === 'null'
  } catch {
    return origin === 'null'
  }
}

function makeHandler(ctx, config) {
  return async function handler(req, res) {
    try {
      if (!allowedOrigin(req)) {
        sendJson(res, 403, { error: 'origin not allowed' })
        return
      }
      const url = new URL(req.url, 'http://localhost')
      const sub = url.pathname.slice(ROUTE_PREFIX.length) || '/'
      const method = req.method || 'GET'
      const query = Object.fromEntries(url.searchParams.entries())
      const index = buildIndex(ctx, config, { refresh: query.refresh === '1' })

      if (method === 'GET' && sub === '/state') {
        sendJson(res, 200, {
          ...index,
          drawings: index.drawings.map(publicEntry),
          client: clientState.hello,
        })
        return
      }
      if (method === 'GET' && sub === '/diag') {
        const clientModules = ctx.get('clientModules')
        const graph = clientModules && typeof clientModules.graph === 'function' ? clientModules.graph() : null
        sendJson(res, 200, {
          roots: index.roots,
          client: clientState.hello,
          rows: graph && Array.isArray(graph.entries)
            ? graph.entries.map((entry) => ({ id: entry.id, rev: entry.rev, url: entry.url, immediately: entry.immediately }))
            : null,
          clientPath: clientModules && typeof clientModules.clientPath === 'function'
            ? clientModules.clientPath(PACKAGE_NAME)
            : null,
        })
        return
      }
      if (method === 'POST' && sub === '/hello') {
        const body = await readBody(req)
        clientState.hello = {
          at: Date.now(),
          ok: body.ok !== false,
          stage: typeof body.stage === 'string' ? body.stage : undefined,
          error: typeof body.error === 'string' ? body.error : undefined,
        }
        sendJson(res, 200, { ok: true })
        return
      }
      if (sub === '/doc') {
        if (method === 'GET') {
          const entry = resolveEntry(index, { id: query.id, name: query.name })
          sendJson(res, 200, readDocument(entry))
          return
        }
        if (method === 'PUT') {
          const body = await readBody(req)
          const id = query.id
          if (!id) {
            sendJson(res, 200, saveByName(index, query.name, body, { root: query.root, dir: query.dir }))
            return
          }
          const entry = resolveEntry(index, { id })
          sendJson(res, 200, writeDocument(entry, body, {
            baseMtime: query.baseMtime === undefined ? null : Number(query.baseMtime),
            force: query.force === '1',
          }))
          return
        }
        if (method === 'POST') {
          const body = await readBody(req)
          // { id | name, content } saves (upsert) for beacon flushes.
          if (body && body.content !== undefined) {
            if (body.id) {
              const entry = resolveEntry(index, { id: body.id })
              sendJson(res, 200, writeDocument(entry, body.content))
            } else {
              sendJson(res, 200, saveByName(index, body.name, body.content, { root: body.root, dir: body.dir }))
            }
            return
          }
          const root = rootFromSpec(index, body && body.root, null)
          sendJson(res, 200, createDocument(index, root, { name: body && body.name, dir: body && body.dir }))
          return
        }
        if (method === 'DELETE') {
          const entry = resolveEntry(index, { id: query.id, name: query.name })
          sendJson(res, 200, deleteDocument(entry))
          return
        }
      }
      if (method === 'POST' && sub === '/rename') {
        const body = await readBody(req)
        const entry = resolveEntry(index, { id: body && (body.id || body.from), name: body && body.name })
        sendJson(res, 200, renameDocument(entry, body && body.to))
        return
      }
      sendJson(res, 404, { error: 'not found' })
    } catch (error) {
      const status = error && Number.isInteger(error.status) ? error.status : 400
      sendJson(res, status, {
        error: String((error && error.message) || error),
        code: error && typeof error.code === 'string' ? error.code : undefined,
      })
    }
  }
}

function listToolResult(ctx, config, agent, args) {
  const index = buildIndex(ctx, config, { agent })
  const query = typeof (args && args.query) === 'string' ? args.query.trim().toLowerCase() : ''
  const rootSpec = args && args.root
  let rootFilter = null
  if (rootSpec) {
    const root = rootFromSpec(index, rootSpec, null)
    rootFilter = root.id
  }
  const drawings = index.drawings.filter((drawing) => {
    if (rootFilter && drawing.rootId !== rootFilter) return false
    if (!query) return true
    return drawing.name.toLowerCase().includes(query)
      || drawing.relPath.toLowerCase().includes(query)
      || drawing.rootTitle.toLowerCase().includes(query)
  })
  return {
    storageDir: index.configuredStorageDir || undefined,
    primaryRootId: index.primaryRootId,
    roots: index.roots.map((root) => ({
      id: root.id,
      title: root.title,
      path: root.path,
      kind: root.kind,
      drawingCount: root.drawingCount,
    })),
    drawings: drawings.map((drawing) => ({
      ...publicEntry(drawing),
      // Absolute coordinates inside the workspace, for the agent's file tools.
      path: entryPath(drawing),
    })),
  }
}

function makeTool(ctx, config) {
  return {
    name: 'excalidraw',
    description:
      'Manage Excalidraw whiteboard drawings stored as .excalidraw files across all DSH '
      + 'workspace directories. `list` aggregates every workspace; read/save/delete/rename '
      + 'address a drawing by its stable id (preferred) or by a unique file name; `create` '
      + 'targets one workspace and the `excalidraw` subfolder unless `root`/`dir` say otherwise. '
      + 'Actions: list, read, save, create, delete, rename.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'read', 'save', 'create', 'delete', 'rename'],
          description: 'Operation to run.',
        },
        id: {
          type: 'string',
          description: 'Stable drawing id from `list`; preferred for read, save, delete and rename.',
        },
        name: {
          type: 'string',
          description: 'Drawing name; the .excalidraw suffix is added when missing. With create, or save without id, the file is created in the target workspace.',
        },
        root: {
          type: 'string',
          description: 'Target workspace: root id, path, or title. Defaults to the calling session workspace.',
        },
        dir: {
          type: 'string',
          description: 'Subfolder inside the workspace when creating; defaults to `excalidraw`.',
        },
        query: {
          type: 'string',
          description: 'With list: only drawings whose name, path, or workspace contains this text.',
        },
        content: {
          description: 'Drawing document JSON ({ type, version, elements, appState, files }), as an object or its JSON string. Required for save.',
        },
        to: {
          type: 'string',
          description: 'Target name for rename.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { description: 'Operation result as JSON.' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args, exec) {
      const agent = exec && exec.agent
      const index = buildIndex(ctx, config, { agent })
      switch (args.action) {
        case 'list':
          return listToolResult(ctx, config, agent, args)
        case 'read': {
          const entry = resolveEntry(index, args)
          return readDocument(entry)
        }
        case 'save': {
          if (args.id) {
            const entry = resolveEntry(index, { id: args.id })
            return writeDocument(entry, args.content)
          }
          return saveByName(index, args.name, args.content, { root: args.root, dir: args.dir })
        }
        case 'create': {
          const root = rootFromSpec(index, args.root, null)
          return createDocument(index, root, { name: args.name, dir: args.dir })
        }
        case 'delete': {
          const entry = resolveEntry(index, args)
          return deleteDocument(entry)
        }
        case 'rename': {
          const entry = resolveEntry(index, args)
          return renameDocument(entry, args.to)
        }
        default:
          throw new Error('unknown action: ' + String(args.action))
      }
    },
  }
}

export const inject = ['tools', 'webServer']

export function apply(ctx, config) {
  const tools = ctx.get('tools')
  ctx.effect(() => tools.register(makeTool(ctx, config)), 'excalidraw: tool')

  const webServer = ctx.get('webServer')
  if (webServer) {
    ctx.effect(
      () => webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler: makeHandler(ctx, config) }),
      'excalidraw: route',
    )
  }
}
