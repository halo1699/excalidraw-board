/**
 * Excalidraw island: a self-contained React app (its own React + react-dom)
 * mounted into a plain <div> owned by the thin module-table shell. All visible
 * UI lives here; the shell only mounts/unmounts this island.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Excalidraw } from '@excalidraw/excalidraw'
import excalidrawCss from './excalidraw.css'

if (typeof excalidrawCss !== 'string') {
  throw new Error('Excalidraw stylesheet was not bundled as text')
}

if (typeof window !== 'undefined' && window.EXCALIDRAW_ASSET_PATH === undefined) {
  // Font asset candidates tried in order by Excalidraw's font loader.
  window.EXCALIDRAW_ASSET_PATH = [
    'https://registry.npmmirror.com/@excalidraw/excalidraw/0.18.0/files/dist/prod/',
    'https://cdn.jsdelivr.net/npm/@excalidraw/excalidraw@0.18.0/dist/prod/',
  ]
}

const STORAGE_KEY_LAST = 'dsh.excalidraw.lastDrawing'
const STORAGE_KEY_LAST_ROOT = 'dsh.excalidraw.lastRoot'
const STORAGE_KEY_COLLAPSED = 'dsh.excalidraw.collapsedWorkspaces'
const STORAGE_KEY_COLLAPSED_FOLDERS = 'dsh.excalidraw.collapsedFolders'
const AUTOSAVE_MS = 700
const POLL_MS = 15000

const CHROME_CSS = `
.dsh-exc-root { position: relative; height: 100%; width: 100%; display: flex; flex-direction: column;
  background: var(--dsw-alias-bg-base, transparent); color: var(--dsw-alias-label-primary, inherit);
  font-family: inherit; font-size: 13px; overflow: hidden; }
.dsh-exc-bar { display: flex; align-items: center; gap: 8px; padding: 0 12px; height: 48px;
  flex: none; border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.3)); }
.dsh-exc-back { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 8px 0 6px;
  margin-right: 2px; border: 1px solid transparent; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary, inherit); font: inherit; cursor: pointer; }
.dsh-exc-back:hover { background: rgba(127,127,127,0.12);
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #1f2328) 7%, transparent);
  color: var(--dsw-alias-label-primary, inherit); }
.dsh-exc-heading { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.dsh-exc-title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  max-width: 380px; }
.dsh-exc-subtitle { font-size: 11px; color: var(--dsw-alias-label-secondary, inherit); overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; max-width: 380px; }
.dsh-exc-status { margin-left: auto; display: inline-flex; align-items: center; gap: 6px;
  color: var(--dsw-alias-label-secondary, inherit); font-size: 12px; white-space: nowrap; }
.dsh-exc-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex: none; }
.dsh-exc-btn { height: 28px; display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.35)); border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.14));
  color: var(--dsw-alias-label-primary, inherit); padding: 0 10px; cursor: pointer; font: inherit;
  white-space: nowrap; }
.dsh-exc-btn:hover { border-color: var(--dsw-alias-border-l2, rgba(127,127,127,0.55)); }
.dsh-exc-btn:disabled { opacity: 0.5; cursor: default; }
.dsh-exc-btn-primary { background: var(--dsw-alias-brand-primary, #247bbf);
  color: var(--dsw-alias-bg-base, #fff); border-color: transparent; }
.dsh-exc-btn-danger { background: var(--dsw-alias-state-error-primary, #c0392b);
  color: #fff; border-color: transparent; }
.dsh-exc-icon-btn { width: 28px; height: 28px; display: inline-flex; align-items: center;
  justify-content: center; border: 1px solid transparent; border-radius: 6px;
  background: transparent; color: var(--dsw-alias-label-secondary, inherit);
  cursor: pointer; padding: 0; flex: none; }
.dsh-exc-icon-btn:hover { color: var(--dsw-alias-label-primary, inherit);
  background: rgba(127,127,127,0.12);
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #1f2328) 7%, transparent); }
.dsh-exc-body { display: flex; flex: 1; min-height: 0; }
.dsh-exc-side { width: 272px; flex: none; display: flex; flex-direction: column; min-height: 0;
  border-right: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.3));
  background: var(--dsw-alias-bg-layer-1, transparent); }
.dsh-exc-side-head { display: flex; align-items: center; gap: 6px; padding: 8px; flex: none; }
.dsh-exc-search { flex: 1; display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.35)); border-radius: 6px;
  background: var(--dsw-alias-bg-base, transparent); color: var(--dsw-alias-label-secondary, inherit); }
.dsh-exc-search:focus-within { border-color: var(--dsw-alias-brand-primary, #247bbf); }
.dsh-exc-search input { flex: 1; min-width: 0; border: none; outline: none; background: transparent;
  color: var(--dsw-alias-label-primary, inherit); font: inherit; padding: 0; }
.dsh-exc-search button { border: none; background: transparent; color: var(--dsw-alias-label-secondary, inherit);
  cursor: pointer; font-size: 14px; line-height: 1; padding: 0 1px; }
.dsh-exc-search button:hover { color: var(--dsw-alias-label-primary, inherit); }
.dsh-exc-list { flex: 1; overflow-y: auto; padding: 0 6px 6px; }
.dsh-exc-group { margin-bottom: 2px; }
.dsh-exc-group-head { width: 100%; display: flex; align-items: center; gap: 6px; padding: 6px;
  border: none; border-radius: 6px; background: transparent; font: inherit; cursor: pointer;
  color: var(--dsw-alias-label-secondary, inherit); text-align: left; }
.dsh-exc-group-head:hover { background: rgba(127,127,127,0.1);
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #1f2328) 6%, transparent); }
.dsh-exc-group-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; font-size: 12px; font-weight: 600; }
.dsh-exc-group-count { font-size: 11px; min-width: 16px; text-align: right; }
.dsh-exc-row { position: relative; display: flex; flex-direction: column; gap: 1px; padding: 6px 8px;
  border-radius: 6px; }
.dsh-exc-row:hover { background: rgba(127,127,127,0.12);
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #1f2328) 7%, transparent); }
.dsh-exc-row.active { background: rgba(127,127,127,0.16);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #247bbf) 12%, transparent);
  box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary, #247bbf); }
.dsh-exc-open { display: flex; flex-direction: column; gap: 1px; width: 100%; min-width: 0;
  padding: 0 18px 0 0; border: none; background: transparent; color: inherit; font: inherit;
  text-align: left; cursor: pointer; }
.dsh-exc-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; font-size: 12px; }
.dsh-exc-meta { font-size: 11px; color: var(--dsw-alias-label-secondary, inherit); overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-exc-del { position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
  width: 22px; height: 22px; display: none; align-items: center; justify-content: center;
  border: none; border-radius: 4px; background: transparent;
  color: var(--dsw-alias-label-secondary, inherit); cursor: pointer; padding: 0; }
.dsh-exc-row:hover .dsh-exc-del, .dsh-exc-row.active .dsh-exc-del,
.dsh-exc-row:focus-within .dsh-exc-del, .dsh-exc-del:focus-visible { display: inline-flex; }
.dsh-exc-del:hover { color: var(--dsw-alias-state-error-primary, #c0392b);
  background: var(--dsw-alias-bg-overlay, rgba(127,127,127,0.2)); }
/* Folder tree: every level is indented one step, and a folder row reads as a
   container rather than a drawing. */
.dsh-exc-folder { display: flex; align-items: center; gap: 6px; width: 100%;
  padding: 5px 8px; border: none; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-primary, inherit); font: inherit; font-size: 12px;
  font-weight: 600; cursor: pointer; text-align: left; }
.dsh-exc-folder:hover { background: rgba(127,127,127,0.12);
  background: color-mix(in srgb, var(--dsw-alias-label-primary, #1f2328) 7%, transparent); }
.dsh-exc-folder-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; }
.dsh-exc-folder-count { font-size: 11px; font-weight: 400; min-width: 16px; text-align: right;
  color: var(--dsw-alias-label-secondary, inherit); }
/* The indent guide: one vertical rule per ancestor level. */
.dsh-exc-indent { display: flex; flex: none; align-self: stretch; }
.dsh-exc-indent-line { width: 12px; flex: none; border-left: 1px solid
  var(--dsw-alias-border-l1, rgba(127,127,127,0.28)); margin-left: 5px; }
.dsh-exc-file-line { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-exc-file-size { font-size: 10px; flex: none; color: var(--dsw-alias-label-secondary, inherit); }
.dsh-exc-newrow { display: flex; align-items: center; gap: 6px; width: 100%; padding: 6px 8px;
  border: 1px dashed var(--dsw-alias-border-l1, rgba(127,127,127,0.35)); border-radius: 6px;
  background: transparent; color: var(--dsw-alias-label-secondary, inherit); font: inherit;
  font-size: 12px; cursor: pointer; text-align: left; }
.dsh-exc-newrow:hover { border-color: var(--dsw-alias-border-l2, rgba(127,127,127,0.55));
  color: var(--dsw-alias-label-primary, inherit); }
@media (hover: none), (pointer: coarse) {
  .dsh-exc-del { display: inline-flex; }
}
.dsh-exc-side-foot { flex: none; padding: 6px 12px; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.3));
  font-size: 11px; color: var(--dsw-alias-label-secondary, inherit); }
.dsh-exc-note { padding: 10px 8px; font-size: 12px; color: var(--dsw-alias-label-secondary, inherit);
  line-height: 1.6; }
.dsh-exc-canvas { flex: 1; min-width: 0; position: relative; }
.dsh-exc-canvas-host { position: absolute; inset: 0; }
/* The editor's own edge chrome is hidden: the whiteboard panel already has
   its own bar and rail, and the embedded editor's bottom-left cluster (the
   undo/redo pair, whose tooltip reads 撤销/重做), the sidebar trigger, the
   footer with the zoom controls, the top-right buttons and the tool hint
   strip only duplicate what the panel offers. The keyboard shortcuts still
   work: undo/redo Ctrl/Cmd+Z and Ctrl/Cmd+Y, zoom Ctrl+wheel and Ctrl+0,
   the command palette Ctrl/Cmd+/. */
.dsh-exc-canvas-host .excalidraw .undo-redo-buttons,
.dsh-exc-canvas-host .excalidraw .sidebar-trigger__label-element,
.dsh-exc-canvas-host .excalidraw .sidebar__dock,
.dsh-exc-canvas-host .excalidraw .layer-ui__wrapper__footer-left,
.dsh-exc-canvas-host .excalidraw .layer-ui__wrapper__footer-right,
.dsh-exc-canvas-host .excalidraw .footer-center,
.dsh-exc-canvas-host .excalidraw .layer-ui__wrapper__top-right,
.dsh-exc-canvas-host .excalidraw .HintViewer { display: none !important; }
.dsh-exc-empty { height: 100%; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 10px; padding: 24px; text-align: center;
  color: var(--dsw-alias-label-secondary, inherit); }
.dsh-exc-empty-art { color: var(--dsw-alias-label-secondary, inherit); opacity: 0.45; }
.dsh-exc-empty-title { color: var(--dsw-alias-label-primary, inherit); font-weight: 600; }
.dsh-exc-hint { font-size: 12px; line-height: 1.7; max-width: 360px; }
.dsh-exc-error { display: flex; align-items: center; gap: 8px; flex: none; padding: 6px 12px;
  font-size: 12px; color: var(--dsw-alias-state-error-primary, #c0392b);
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.3));
  background: var(--dsw-alias-bg-layer-1, transparent); }
.dsh-exc-error span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-exc-overlay { position: absolute; inset: 0; z-index: 20; display: flex; align-items: center;
  justify-content: center; background: rgba(0, 0, 0, 0.32); }
.dsh-exc-dialog { width: 380px; max-width: calc(100% - 32px); max-height: calc(100% - 32px);
  overflow-y: auto; display: flex; flex-direction: column;
  gap: 12px; padding: 16px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.45));
  background: var(--dsw-alias-bg-overlay, #fff); color: var(--dsw-alias-label-primary, #1f2328);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.28); }
.dsh-exc-dialog-title { font-size: 13px; font-weight: 600; }
.dsh-exc-dialog-message { font-size: 12px; line-height: 1.7;
  color: var(--dsw-alias-label-secondary, inherit); }
.dsh-exc-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px;
  color: var(--dsw-alias-label-secondary, inherit); }
.dsh-exc-field input, .dsh-exc-field select { height: 30px; padding: 0 8px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.35));
  background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, #1f2328);
  font: inherit; }
.dsh-exc-field input:focus, .dsh-exc-field select:focus {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf); outline-offset: -1px; }
.dsh-exc-dialog-hint { font-size: 11px; line-height: 1.6; word-break: break-all;
  color: var(--dsw-alias-label-secondary, inherit); }
.dsh-exc-dialog-error { font-size: 12px; color: var(--dsw-alias-state-error-primary, #c0392b); }
.dsh-exc-dialog-row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 2px; }
.dsh-exc-back:focus-visible, .dsh-exc-btn:focus-visible, .dsh-exc-icon-btn:focus-visible,
.dsh-exc-open:focus-visible, .dsh-exc-group-head:focus-visible, .dsh-exc-del:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf); outline-offset: 1px; }
`

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function writeStorage(key, value) {
  try {
    if (value === null || value === undefined) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch { /* storage may be unavailable */ }
}

function statusColor(status) {
  if (status === 'error') return 'var(--dsw-alias-state-error-primary, #c0392b)'
  if (status === 'saved' || status === 'reloaded') return 'var(--dsw-alias-state-success-primary, #2e7d32)'
  if (status === 'dirty' || status === 'saving') return 'var(--dsw-alias-state-warn-primary, #b26a00)'
  return 'var(--dsw-alias-state-idle-primary, #8a9199)'
}

function excLang(localeId) {
  const id = String(localeId || '').toLowerCase()
  if (id.startsWith('zh-tw') || id.startsWith('zh-hk')) return 'zh-TW'
  if (id.startsWith('zh')) return 'zh-CN'
  return 'en'
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}

function pickAppState(appState) {
  if (!appState || typeof appState !== 'object') return {}
  const picked = {
    viewBackgroundColor: appState.viewBackgroundColor,
    scrollX: appState.scrollX,
    scrollY: appState.scrollY,
    zoom: appState.zoom,
    gridSize: appState.gridSize,
    gridStep: appState.gridStep,
    gridModeEnabled: appState.gridModeEnabled,
  }
  for (const key of Object.keys(picked)) {
    if (picked[key] === undefined) delete picked[key]
  }
  return picked
}

/**
 * Cheap content identity used to ignore Excalidraw's load-time onChange echo
 * (which would otherwise mark a freshly opened board dirty and rewrite it).
 * Numeric only: this runs for every canvas change.
 */
function docSignature(elements, files, appState) {
  let checksum = 0
  if (Array.isArray(elements)) {
    checksum = elements.length
    for (const element of elements) {
      if (!element || typeof element !== 'object') continue
      checksum = (checksum * 31
        + (element.version || 0) * 7
        + (element.versionNonce || 0)
        + (element.isDeleted ? 3 : 0)) % 2147483647
    }
  }
  let fileChecksum = 0
  if (files && typeof files === 'object') {
    for (const key of Object.keys(files)) fileChecksum = (fileChecksum * 31 + key.length) % 2147483647
  }
  const background = appState && appState.viewBackgroundColor
    ? String(appState.viewBackgroundColor).toLowerCase()
    : '#ffffff'
  return checksum + '|' + fileChecksum + '|' + background
}

function withQuery(path, params) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const query = search.toString()
  return query ? path + '?' + query : path
}

/** Map Host error codes to short localized text; keep the rest verbatim. */
function friendlyMessage(error, tr) {
  const message = String((error && error.message) || error)
  const code = error && error.code
  if (code === 'not-found' || /drawing not found/i.test(message)) return tr('errorNotFound')
  if (code === 'conflict' || /changed on disk/i.test(message)) return tr('errorConflict')
  if (/already exists/i.test(message)) return tr('errorExists')
  return message
}

function IconSearch() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
      <circle cx="7" cy="7" r="4.4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.3 10.3L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconRefresh() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
      <path d="M13 8a5 5 0 1 1-1.46-3.54" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M13 2.5V5.6H9.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconChevron({ open }) {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden focusable="false"
      style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 120ms ease', flex: 'none' }}>
      <path d="M4.4 2.6L8 6l-3.6 3.4" stroke="currentColor" strokeWidth="1.5"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconBack() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
      <path d="M9.6 3.4L4.9 8l4.7 4.6" stroke="currentColor" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconTrash() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden focusable="false">
      <path d="M3.2 4.5h9.6M6.3 4.5V3.2c0-.4.3-.7.7-.7h2c.4 0 .7.3.7.7v1.3M4.6 4.5l.5 8c0 .4.4.8.8.8h4.2c.4 0 .8-.4.8-.8l.5-8"
        stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconFolder({ open }) {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden focusable="false" style={{ flex: 'none' }}>
      <path
        d={open
          ? 'M2 4.4c0-.5.4-.9.9-.9h3.2l1.4 1.5h5.6c.5 0 .9.4.9.9v6.2c0 .5-.4.9-.9.9H2.9c-.5 0-.9-.4-.9-.9V4.4z'
          : 'M2 4.4c0-.5.4-.9.9-.9h3.2l1.4 1.5h5.6c.5 0 .9.4.9.9v6.2c0 .5-.4.9-.9.9H2.9c-.5 0-.9-.4-.9-.9V4.4z'}
        stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"
        fill={open ? 'color-mix(in srgb, currentColor 16%, transparent)' : 'none'}
      />
      {open ? (
        <path d="M2 7.1h12v5c0 .5-.4.9-.9.9H2.9c-.5 0-.9-.4-.9-.9v-5z"
          fill="color-mix(in srgb, currentColor 22%, transparent)" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      ) : null}
    </svg>
  )
}

function IconFile() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden focusable="false" style={{ flex: 'none' }}>
      <path d="M3.6 2.9c0-.5.4-.9.9-.9h4.6l3.4 3.4v7.7c0 .5-.4.9-.9.9H4.5c-.5 0-.9-.4-.9-.9V2.9z"
        stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M9.1 2v2.6c0 .4.3.7.7.7h2.7" stroke="currentColor" strokeWidth="1.3"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Split a drawing's workspace-relative path into directory segments and the
 * file name. Paths use '/' on every platform because the Host normalizes them.
 */
function splitRelPath(relPath, fileName) {
  const raw = String(relPath || '')
  const segments = raw.split('/').filter(Boolean)
  const last = segments.length > 0 ? segments[segments.length - 1] : ''
  const dirs = segments.slice(0, -1)
  // A path without a directory part keeps the drawing at the workspace root.
  if (dirs.length === 0) return { dirs: [], file: last || fileName || '' }
  return { dirs, file: last || fileName || '' }
}

/**
 * Build a folder tree for one workspace's drawings.
 *
 * Every drawing contributes its directory chain, so shared folders appear
 * once. Folders sort before files, and both sort by name. The result is a
 * nested list of folder and file nodes, each carrying its depth.
 */
function buildTree(drawings) {
  const root = { folders: new Map(), files: [] }
  for (const drawing of drawings) {
    const { dirs, file } = splitRelPath(drawing.relPath, drawing.fileName)
    let node = root
    for (const segment of dirs) {
      let child = node.folders.get(segment)
      if (!child) {
        child = { folders: new Map(), files: [], name: segment }
        node.folders.set(segment, child)
      }
      node = child
    }
    // The Host's `name` drops the .excalidraw suffix, which is what the row
    // shows; the raw file name stays available on the drawing itself.
    node.files.push({ drawing, name: drawing.name || file, sortKey: file })
  }

  const flatten = (node, depth, out) => {
    const folders = [...node.folders.values()]
    folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    for (const folder of folders) {
      const children = []
      flatten(folder, depth + 1, children)
      out.push({ type: 'folder', depth, name: folder.name, children })
    }
    const files = [...node.files]
    files.sort((a, b) => a.sortKey.localeCompare(b.sortKey, undefined, { numeric: true }))
    for (const item of files) out.push({ type: 'file', depth, drawing: item.drawing, name: item.name })
  }

  const out = []
  flatten(root, 0, out)
  return out
}

/**
 * Count the drawings under a flattened tree node, recursively.
 */
function countDrawings(node) {
  let total = 0
  for (const child of node.children || []) {
    total += child.type === 'folder' ? countDrawings(child) : 1
  }
  return total
}

function EmptyArt() {
  return (
    <svg width="52" height="52" viewBox="0 0 36 36" fill="none" aria-hidden focusable="false">
      <rect x="4.5" y="6.5" width="27" height="19" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M18 25.5v5M13 32l5-1.6 5 1.6" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.6 20.2l4.4-6.2 3.3 3.7 2.7-2.5 4.4 4.8" stroke="currentColor" strokeWidth="1.7"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function App({ bridge }) {
  const tr = useCallback((key, vars) => {
    let text
    try {
      text = bridge.t(key)
    } catch {
      text = key
    }
    if (typeof text !== 'string') text = key
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.split('{' + name + '}').join(String(value))
      }
    }
    return text
  }, [bridge])

  const [index, setIndex] = useState(null)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState(null)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState(() => {
    const stored = readStorage(STORAGE_KEY_COLLAPSED, [])
    return new Set(Array.isArray(stored) ? stored : [])
  })
  const [collapsedFolders, setCollapsedFolders] = useState(() => {
    const stored = readStorage(STORAGE_KEY_COLLAPSED_FOLDERS, [])
    return new Set(Array.isArray(stored) ? stored : [])
  })
  const [current, setCurrent] = useState(null)
  const [initialData, setInitialData] = useState(null)
  const [loadToken, setLoadToken] = useState(0)
  const [status, setStatus] = useState('ready')
  const [error, setError] = useState(null)
  const [blocked, setBlocked] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [scheme, setScheme] = useState(() => bridge.colorScheme())
  const [localeId, setLocaleId] = useState(() => bridge.localeId())

  const pendingRef = useRef(null)
  const timerRef = useRef(null)
  const currentRef = useRef(null)
  const loadedMtimeRef = useRef(0)
  const loadedSignatureRef = useRef('')
  const savedContentRef = useRef(null)
  const loadSeqRef = useRef(0)
  const reloadTimerRef = useRef(null)
  const saveChainRef = useRef(Promise.resolve())
  const inFlightRef = useRef(new Set())
  const restoredRef = useRef(false)
  const dialogRef = useRef(null)
  currentRef.current = current

  const request = useCallback(async (method, path, body, opts) => {
    const res = await fetch(bridge.apiBase + path, {
      method,
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...opts,
    })
    let data = {}
    try {
      data = await res.json()
    } catch {
      data = {}
    }
    if (!res.ok || data.error) {
      const failure = new Error(data.error || 'HTTP ' + res.status)
      failure.code = typeof data.code === 'string' ? data.code : undefined
      failure.status = res.status
      throw failure
    }
    return data
  }, [bridge])

  const reloadDoc = useCallback(async (entry, silent) => {
    const seq = ++loadSeqRef.current
    try {
      const data = await request('GET', '/doc?id=' + encodeURIComponent(entry.id))
      if (seq !== loadSeqRef.current) return false
      const content = data.content && typeof data.content === 'object' ? data.content : {}
      const appState = content.appState && typeof content.appState === 'object' ? content.appState : {}
      const hasView = typeof appState.scrollX === 'number' && typeof appState.scrollY === 'number'
      loadedMtimeRef.current = data.mtimeMs
      loadedSignatureRef.current = docSignature(content.elements || [], content.files || {}, appState)
      savedContentRef.current = null
      setInitialData({
        elements: Array.isArray(content.elements) ? content.elements : [],
        appState: pickAppState(appState),
        files: content.files && typeof content.files === 'object' ? content.files : {},
        scrollToContent: !hasView,
      })
      setCurrent({
        id: data.id,
        name: data.name,
        fileName: data.fileName,
        relPath: data.relPath,
        dir: data.dir,
        size: data.size,
        mtimeMs: data.mtimeMs,
        rootId: data.rootId,
        rootTitle: data.rootTitle,
        rootPath: data.rootPath,
        kind: data.kind,
      })
      setLoadToken((token) => token + 1)
      setError(null)
      setBlocked(false)
      if (silent) {
        setStatus('reloaded')
        if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current)
        reloadTimerRef.current = setTimeout(() => {
          reloadTimerRef.current = null
          setStatus((previous) => (previous === 'reloaded' ? 'saved' : previous))
        }, 2200)
      } else {
        setStatus('saved')
        writeStorage(STORAGE_KEY_LAST, entry.id)
        writeStorage(STORAGE_KEY_LAST_ROOT, data.rootId)
      }
      return true
    } catch (e) {
      if (seq !== loadSeqRef.current) return false
      setStatus('error')
      setError(tr('openFailed') + ': ' + friendlyMessage(e, tr))
      return false
    }
  }, [request, tr])

  const refreshList = useCallback(async (opts) => {
    try {
      const data = await request('GET', '/state' + (opts && opts.force ? '?refresh=1' : ''))
      setIndex(data)
      setLoading(false)
      setListError(null)
      const active = currentRef.current
      if (!active) return data
      const found = (data.drawings || []).find((drawing) => drawing.id === active.id)
      if (!found) {
        if (!pendingRef.current) {
          setCurrent(null)
          setInitialData(null)
          setStatus('ready')
          writeStorage(STORAGE_KEY_LAST, null)
          setError(tr('fileGone', { name: active.fileName }))
        } else {
          setError(tr('fileGoneDirty'))
        }
        return data
      }
      if (found.mtimeMs !== active.mtimeMs && !pendingRef.current
        && found.mtimeMs !== loadedMtimeRef.current) {
        // Let reloadDoc swap metadata and content together, so the editor
        // never mounts new metadata beside the previous document.
        await reloadDoc(found, true)
      } else if (found.name !== active.name || found.relPath !== active.relPath
        || found.rootTitle !== active.rootTitle) {
        setCurrent(found)
      }
      return data
    } catch (e) {
      setLoading(false)
      setListError(tr('listFailed') + ': ' + e.message)
      return null
    }
  }, [request, reloadDoc, tr])

  const saveNow = useCallback((id, content, opts) => {
    const force = Boolean(opts && opts.force)
    if (!force && (savedContentRef.current === content || inFlightRef.current.has(content))) {
      if (pendingRef.current === content) {
        pendingRef.current = null
        setStatus('saved')
      }
      return Promise.resolve(true)
    }
    setStatus('saving')
    inFlightRef.current.add(content)
    const task = saveChainRef.current.then(async () => {
      try {
        // Read the base version here, not at enqueue time: an earlier queued
        // save may already have advanced the file's mtime.
        const baseMtime = loadedMtimeRef.current > 0 ? loadedMtimeRef.current : undefined
        const saved = await request(
          'PUT',
          withQuery('/doc', { id, baseMtime, force: force ? 1 : undefined }),
          content,
        )
        loadedMtimeRef.current = saved.mtimeMs
        savedContentRef.current = content
        loadedSignatureRef.current = docSignature(content.elements, content.files, content.appState)
        if (pendingRef.current === content) pendingRef.current = null
        setCurrent((previous) => (previous && previous.id === saved.id
          ? { ...previous, mtimeMs: saved.mtimeMs, size: saved.size }
          : previous))
        setStatus(pendingRef.current ? 'dirty' : 'saved')
        setError(null)
        setBlocked(false)
        return true
      } catch (e) {
        setStatus('error')
        if (e.code === 'conflict') {
          setError(tr('conflictHint'))
          setDialog({ kind: 'conflict', content, error: null })
        } else {
          setError(tr('saveFailed') + ': ' + friendlyMessage(e, tr))
        }
        return false
      }
    })
    saveChainRef.current = task.then(
      () => { inFlightRef.current.delete(content) },
      () => { inFlightRef.current.delete(content) },
    )
    return task
  }, [request, tr])

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const entry = currentRef.current
    const content = pendingRef.current
    if (!entry || !content) return true
    return await saveNow(entry.id, content)
  }, [saveNow])

  /** Fire-and-forget save used on unmount/page hide. */
  const flushUnsafe = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const entry = currentRef.current
    const content = pendingRef.current
    if (!entry || !content) return
    pendingRef.current = null
    const payload = { id: entry.id, content }
    try {
      const body = JSON.stringify(payload)
      // Browsers cap keepalive bodies near 64 KiB; larger boards are sent as a
      // normal request while the page is still alive.
      if (body.length <= 60000) {
        request('POST', '/doc', payload, { keepalive: true }).catch(() => {})
      } else {
        fetch(bridge.apiBase + '/doc', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
        }).catch(() => {})
      }
    } catch { /* best effort */ }
  }, [bridge, request])

  const openEntry = useCallback(async (entry) => {
    if (currentRef.current && currentRef.current.id === entry.id) return true
    if (!(await flush())) {
      setBlocked(true)
      return false
    }
    return await reloadDoc(entry, false)
  }, [flush, reloadDoc])

  const discardPending = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    pendingRef.current = null
    setBlocked(false)
    setStatus('saved')
    setError(null)
  }, [])

  const createDoc = useCallback(async (rawName, rootId) => {
    const name = String(rawName || '').trim()
    if (!name) return tr('nameRequired')
    if (!(await flush())) {
      setBlocked(true)
      return tr('saveFailed')
    }
    try {
      const created = await request('POST', '/doc', { name, root: rootId })
      await refreshList({ force: true })
      const opened = await reloadDoc(created, false)
      return opened ? null : tr('openFailed')
    } catch (e) {
      return e.message || String(e)
    }
  }, [flush, refreshList, reloadDoc, request, tr])

  const deleteDoc = useCallback(async (entry) => {
    const isCurrent = currentRef.current && currentRef.current.id === entry.id
    const pendingBefore = isCurrent ? pendingRef.current : null
    if (isCurrent) {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      pendingRef.current = null
    }
    try {
      // Deleting the open board must not race a save that is already writing it.
      if (isCurrent) await saveChainRef.current.catch(() => {})
      await request('DELETE', '/doc?id=' + encodeURIComponent(entry.id))
      if (isCurrent) {
        setCurrent(null)
        setInitialData(null)
        setStatus('ready')
        savedContentRef.current = null
        loadedSignatureRef.current = ''
        writeStorage(STORAGE_KEY_LAST, null)
      }
      await refreshList({ force: true })
      return null
    } catch (e) {
      if (isCurrent && pendingBefore) pendingRef.current = pendingBefore
      return e.message || String(e)
    }
  }, [refreshList, request])

  const onChange = useCallback((elements, appState, files) => {
    if (!currentRef.current) return
    const nextFiles = files || {}
    const signature = docSignature(elements, nextFiles, appState || {})
    if (signature === loadedSignatureRef.current) {
      // Excalidraw's load echo, or the user undid back to the saved state:
      // nothing to persist, and the board must not look dirty.
      if (pendingRef.current) {
        pendingRef.current = null
        if (timerRef.current) {
          clearTimeout(timerRef.current)
          timerRef.current = null
        }
        setStatus('saved')
      }
      return
    }
    pendingRef.current = {
      type: 'excalidraw',
      version: 2,
      elements,
      appState: {
        viewBackgroundColor: appState ? appState.viewBackgroundColor : undefined,
        scrollX: appState ? appState.scrollX : undefined,
        scrollY: appState ? appState.scrollY : undefined,
        zoom: appState && appState.zoom ? appState.zoom : undefined,
        gridSize: appState ? appState.gridSize : undefined,
        gridStep: appState ? appState.gridStep : undefined,
        gridModeEnabled: appState ? appState.gridModeEnabled : undefined,
      },
      files: nextFiles,
    }
    setStatus('dirty')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      const entry = currentRef.current
      const content = pendingRef.current
      if (entry && content) void saveNow(entry.id, content)
    }, AUTOSAVE_MS)
  }, [saveNow])

  // Poll for drawings the agent (or an editor) writes into any workspace.
  useEffect(() => {
    void refreshList()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refreshList()
    }, POLL_MS)
    const onFocus = () => void refreshList()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshList()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshList])

  // Reopen the drawing left open in this browser.
  useEffect(() => {
    if (!index || restoredRef.current) return
    restoredRef.current = true
    const last = readStorage(STORAGE_KEY_LAST, null)
    if (!last) return
    const entry = index.drawings.find((drawing) => drawing.id === last)
    if (entry) void openEntry(entry)
  }, [index, openEntry])

  // Live theme + locale sync from the Host services.
  useEffect(() => bridge.onThemeChange(() => setScheme(bridge.colorScheme())), [bridge])
  useEffect(() => bridge.onLocaleChange(() => setLocaleId(bridge.localeId())), [bridge])

  // Persist the collapsed workspace groups.
  useEffect(() => {
    writeStorage(STORAGE_KEY_COLLAPSED, [...collapsed])
  }, [collapsed])

  // Persist the collapsed folders inside each workspace's tree.
  useEffect(() => {
    writeStorage(STORAGE_KEY_COLLAPSED_FOLDERS, [...collapsedFolders])
  }, [collapsedFolders])

  // Final-save guards: unmount cleanup and page hide both flush pending edits.
  useEffect(() => () => flushUnsafe(), [flushUnsafe])
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushUnsafe()
    }
    window.addEventListener('pagehide', flushUnsafe)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', flushUnsafe)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [flushUnsafe])

  // Ctrl/Cmd+S saves; Escape closes the dialog.
  const dialogOpen = Boolean(dialog)
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && dialogOpen) {
        setDialog(null)
        return
      }
      if ((event.ctrlKey || event.metaKey) && (event.key === 's' || event.key === 'S')) {
        event.preventDefault()
        event.stopPropagation()
        void flush()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [dialogOpen, flush])

  // Keep Tab inside the open dialog.
  useEffect(() => {
    if (!dialogOpen) return undefined
    const dialogElement = dialogRef.current
    if (!dialogElement) return undefined
    const onKeyDown = (event) => {
      if (event.key !== 'Tab') return
      const focusable = Array.from(dialogElement.querySelectorAll('input, select, button:not([disabled])'))
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    dialogElement.addEventListener('keydown', onKeyDown)
    return () => dialogElement.removeEventListener('keydown', onKeyDown)
  }, [dialogOpen])

  // Warn before a page close discards unsaved edits.
  useEffect(() => {
    const onBeforeUnload = (event) => {
      if (pendingRef.current) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  const roots = index ? index.roots || [] : []
  const drawings = index ? index.drawings || [] : []
  const rememberedRootId = readStorage(STORAGE_KEY_LAST_ROOT, null)
  const defaultRootId = index
    ? (current && current.rootId)
      || (roots.some((root) => root.id === rememberedRootId) ? rememberedRootId : null)
      || index.primaryRootId
      || (roots[0] && roots[0].id)
    : null

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const grouped = new Map()
    for (const drawing of drawings) {
      if (needle) {
        const haystack = [drawing.name, drawing.relPath, drawing.rootTitle].join(' ').toLowerCase()
        if (!haystack.includes(needle)) continue
      }
      const list = grouped.get(drawing.rootId)
      if (list) list.push(drawing)
      else grouped.set(drawing.rootId, [drawing])
    }
    const result = []
    for (const root of roots) {
      const list = grouped.get(root.id) || []
      // A search narrows to matching workspaces; otherwise every workspace is
      // listed, including empty ones, so "all workspaces" is observable.
      if (needle && list.length === 0) continue
      result.push({ root, drawings: list, tree: buildTree(list) })
    }
    result.sort((a, b) => {
      const aHas = a.drawings.length > 0 ? 1 : 0
      const bHas = b.drawings.length > 0 ? 1 : 0
      if (aHas !== bHas) return bHas - aHas
      return (b.root.lastModified || 0) - (a.root.lastModified || 0)
    })
    return result
  }, [drawings, roots, query])

  const visibleCount = groups.reduce((total, group) => total + group.drawings.length, 0)
  const statusKey = status === 'saving' ? 'saving'
    : status === 'dirty' ? 'unsaved'
      : status === 'saved' ? 'saved'
        : status === 'reloaded' ? 'reloaded'
          : status === 'error' ? 'error'
            : 'ready'
  const statusText = tr(statusKey)

  const toggleGroup = (rootId) => {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(rootId)) next.delete(rootId)
      else next.add(rootId)
      return next
    })
  }

  const toggleFolder = (path) => {
    setCollapsedFolders((previous) => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  /**
   * Render one workspace's drawings as a folder tree. Folders are collapsible
   * and indented by their depth; drawings sit under their folder with the
   * same indentation, so a path reads at a glance.
   */
  const renderTree = (group) => {
    const nodes = group.tree
    const out = []
    const walk = (list, prefix) => {
      for (const node of list) {
        if (node.type === 'folder') {
          const path = prefix ? prefix + '/' + node.name : node.name
          const isOpen = !collapsedFolders.has(path)
          const count = countDrawings(node)
          out.push(
            <button
              type="button"
              key={'f:' + path}
              className="dsh-exc-folder"
              style={{ paddingLeft: 8 + node.depth * 14 }}
              aria-expanded={isOpen}
              title={path}
              onClick={() => toggleFolder(path)}
            >
              <span className="dsh-exc-indent">
                {Array.from({ length: node.depth }, (_, index) => (
                  <span className="dsh-exc-indent-line" key={index} />
                ))}
              </span>
              <IconChevron open={isOpen} />
              <IconFolder open={isOpen} />
              <span className="dsh-exc-folder-name">{node.name}</span>
              <span className="dsh-exc-folder-count">{count}</span>
            </button>,
          )
          if (isOpen) walk(node.children, path)
        } else {
          const drawing = node.drawing
          const isActive = current && current.id === drawing.id
          out.push(
            <div
              key={drawing.id}
              className={'dsh-exc-row' + (isActive ? ' active' : '')}
              style={{ paddingLeft: 8 + node.depth * 14 }}
            >
              <button
                type="button"
                className="dsh-exc-open"
                title={drawing.relPath}
                onClick={() => void openEntry(drawing)}
              >
                <span className="dsh-exc-file-line">
                  <span className="dsh-exc-indent">
                    {Array.from({ length: node.depth }, (_, index) => (
                      <span className="dsh-exc-indent-line" key={index} />
                    ))}
                  </span>
                  <IconFile />
                  <span className="dsh-exc-name">{drawing.name}</span>
                  {formatSize(drawing.size) ? (
                    <span className="dsh-exc-file-size">{formatSize(drawing.size)}</span>
                  ) : null}
                </span>
              </button>
              <button
                type="button"
                className="dsh-exc-del"
                title={tr('delete')}
                aria-label={tr('delete')}
                onClick={(event) => {
                  event.stopPropagation()
                  setDialog({ kind: 'delete', entry: drawing, error: null, busy: false })
                }}
              >
                <IconTrash />
              </button>
            </div>,
          )
        }
      }
    }
    walk(nodes, '')
    return out
  }

  const openNewDialog = (rootId) => {
    if (!index) return
    const target = rootId || defaultRootId
    if (!target) {
      setError(tr('noWorkspace'))
      return
    }
    setDialog({ kind: 'new', name: '', rootId: target, error: null, busy: false })
  }

  const submitNew = async () => {
    if (!dialog || dialog.kind !== 'new' || dialog.busy) return
    setDialog((currentDialog) => (currentDialog ? { ...currentDialog, busy: true, error: null } : currentDialog))
    const problem = await createDoc(dialog.name, dialog.rootId)
    if (problem) {
      setDialog((currentDialog) => (currentDialog && currentDialog.kind === 'new'
        ? { ...currentDialog, busy: false, error: problem }
        : currentDialog))
    } else {
      setDialog(null)
    }
  }

  const submitDelete = async () => {
    if (!dialog || dialog.kind !== 'delete' || dialog.busy) return
    setDialog((currentDialog) => (currentDialog ? { ...currentDialog, busy: true, error: null } : currentDialog))
    const problem = await deleteDoc(dialog.entry)
    if (problem) {
      setDialog((currentDialog) => (currentDialog && currentDialog.kind === 'delete'
        ? { ...currentDialog, busy: false, error: problem }
        : currentDialog))
    } else {
      setDialog(null)
    }
  }

  const reloadAfterConflict = async () => {
    const entry = currentRef.current
    setDialog(null)
    pendingRef.current = null
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (entry) await reloadDoc(entry, true)
  }

  const overwriteAfterConflict = async () => {
    if (!dialog || dialog.kind !== 'conflict') return
    const entry = currentRef.current
    const content = dialog.content
    setDialog(null)
    if (!entry || !content) return
    const ok = await saveNow(entry.id, content, { force: true })
    if (!ok) setError(tr('saveFailed'))
  }

  const colorScheme = scheme === 'dark' ? 'dark' : 'light'
  const emptyMessage = query.trim() ? tr('noMatches') : tr('empty')
  const dialogRoot = dialog && dialog.kind === 'new'
    ? roots.find((root) => root.id === dialog.rootId)
    : null
  const subdir = index ? index.defaultSubdir || 'excalidraw' : 'excalidraw'

  return (
    <div className="dsh-exc-root">
      <style dangerouslySetInnerHTML={{ __html: excalidrawCss + CHROME_CSS }} />
      <div className="dsh-exc-bar">
        <button
          type="button"
          className="dsh-exc-back"
          title={tr('back')}
          onClick={() => void flush().then((ok) => {
            if (ok) bridge.onClose()
            else setBlocked(true)
          })}
        >
          <IconBack />
          <span>{tr('back')}</span>
        </button>
        <div className="dsh-exc-heading">
          <span className="dsh-exc-title" title={current ? current.relPath : tr('title')}>
            {current ? current.name : tr('title')}
          </span>
          {current ? (
            <span className="dsh-exc-subtitle">
              {current.rootTitle}{current.dir ? ' / ' + current.dir : ''}
            </span>
          ) : null}
        </div>
        <span className="dsh-exc-status" title={statusText}>
          <span className="dsh-exc-dot" style={{ background: statusColor(status) }} aria-hidden />
          <span role="status" aria-live={status === 'dirty' ? 'off' : 'polite'}>{statusText}</span>
        </span>
        <button
          type="button"
          className="dsh-exc-btn"
          onClick={() => void flush()}
          disabled={status !== 'dirty' && status !== 'error'}
        >
          {tr('save')}
        </button>
        <button
          type="button"
          className="dsh-exc-btn dsh-exc-btn-primary"
          onClick={() => openNewDialog()}
          disabled={!index}
        >
          {tr('new')}
        </button>
      </div>
      {error ? (
        <div className="dsh-exc-error" role="alert">
          <span>{error}</span>
          {(blocked || status === 'error') && current ? (
            <button type="button" className="dsh-exc-btn" onClick={discardPending}>
              {tr('discard')}
            </button>
          ) : null}          <button type="button" className="dsh-exc-btn" onClick={() => setError(null)}>{tr('close')}</button>
        </div>
      ) : null}
      <div className="dsh-exc-body">
        <aside className="dsh-exc-side">
          <div className="dsh-exc-side-head">
            <div className="dsh-exc-search">
              <IconSearch />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={tr('searchPlaceholder')}
                aria-label={tr('searchPlaceholder')}
              />
              {query ? (
                <button type="button" onClick={() => setQuery('')} aria-label={tr('clearSearch')}>×</button>
              ) : null}
            </div>
            <button
              type="button"
              className="dsh-exc-icon-btn"
              title={tr('refresh')}
              aria-label={tr('refresh')}
              onClick={() => void refreshList({ force: true })}
            >
              <IconRefresh />
            </button>
          </div>
          <div className="dsh-exc-list">
            {listError ? <div className="dsh-exc-note">{listError}</div>
              : loading ? <div className="dsh-exc-note">{tr('loading')}</div>
                : groups.length === 0 ? (
                  <div className="dsh-exc-note">
                    <div>{emptyMessage}</div>
                    {!query.trim() ? <div>{tr('emptyHint')}</div> : null}
                  </div>
                ) : groups.map((group) => {
                  const isCollapsed = collapsed.has(group.root.id)
                  return (
                    <div className="dsh-exc-group" key={group.root.id}>
                      <button
                        type="button"
                        className="dsh-exc-group-head"
                        aria-expanded={!isCollapsed}
                        title={group.root.path}
                        onClick={() => toggleGroup(group.root.id)}
                      >
                        <IconChevron open={!isCollapsed} />
                        <span className="dsh-exc-group-title">{group.root.title}</span>
                        <span className="dsh-exc-group-count">{group.drawings.length}</span>
                      </button>
                      {!isCollapsed ? (
                        group.drawings.length === 0 ? (
                          <button
                            type="button"
                            className="dsh-exc-newrow"
                            onClick={() => openNewDialog(group.root.id)}
                          >
                            ＋ {tr('newHere')}
                          </button>
                        ) : (
                          renderTree(group)
                        )
                      ) : null}
                    </div>
                  )
                })}
          </div>
          <div className="dsh-exc-side-foot">
            {tr('count', { n: query.trim() ? visibleCount : drawings.length })}
          </div>
        </aside>
        <div className="dsh-exc-canvas">
          {current && initialData ? (
            <div className="dsh-exc-canvas-host">
              <Excalidraw
                key={current.id + ':' + loadToken}
                initialData={initialData}
                onChange={onChange}
                langCode={excLang(localeId)}
                theme={colorScheme}
                name={current.name}
                UIOptions={{
                  canvasActions: {
                    loadScene: false,
                    saveToActiveFile: false,
                    toggleTheme: false,
                  },
                }}
              />
            </div>
          ) : (
            <div className="dsh-exc-empty">
              <span className="dsh-exc-empty-art"><EmptyArt /></span>
              <span className="dsh-exc-empty-title">{tr('welcome')}</span>
              <span className="dsh-exc-hint">{tr('emptyHint')}</span>
              <button type="button" className="dsh-exc-btn dsh-exc-btn-primary"
                disabled={!index} onClick={() => openNewDialog()}>
                {tr('new')}
              </button>
            </div>
          )}
        </div>
      </div>
      {dialog ? (
        <div
          className="dsh-exc-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null)
          }}
        >
          <div className="dsh-exc-dialog" role="dialog" aria-modal="true" ref={dialogRef}
            aria-label={dialog.kind === 'new' ? tr('newTitle')
              : dialog.kind === 'delete' ? tr('deleteTitle') : tr('conflictTitle')}>
            {dialog.kind === 'new' ? (
              <>
                <div className="dsh-exc-dialog-title">{tr('newTitle')}</div>
                <label className="dsh-exc-field">
                  <span>{tr('name')}</span>
                  <input
                    autoFocus
                    maxLength={80}
                    value={dialog.name}
                    placeholder={tr('namePlaceholder')}
                    onChange={(event) => setDialog((currentDialog) => (
                      currentDialog ? { ...currentDialog, name: event.target.value, error: null } : currentDialog
                    ))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        void submitNew()
                      }
                    }}
                  />
                </label>
                <label className="dsh-exc-field">
                  <span>{tr('workspace')}</span>
                  <select
                    value={dialog.rootId || ''}
                    onChange={(event) => setDialog((currentDialog) => (
                      currentDialog ? { ...currentDialog, rootId: event.target.value, error: null } : currentDialog
                    ))}
                  >
                    {roots.map((root) => (
                      <option key={root.id} value={root.id}>{root.title}</option>
                    ))}
                  </select>
                </label>
                <div className="dsh-exc-dialog-hint" title={dialogRoot ? dialogRoot.path : undefined}>
                  {tr('workspaceHint', {
                    path: (dialogRoot ? dialogRoot.title : '') + ' / ' + subdir,
                  })}
                </div>
                {dialog.error ? <div className="dsh-exc-dialog-error">{dialog.error}</div> : null}
                <div className="dsh-exc-dialog-row">
                  <button type="button" className="dsh-exc-btn" disabled={dialog.busy}
                    onClick={() => setDialog(null)}>
                    {tr('cancel')}
                  </button>
                  <button type="button" className="dsh-exc-btn dsh-exc-btn-primary"
                    disabled={dialog.busy || !dialog.name.trim()} onClick={() => void submitNew()}>
                    {tr('create')}
                  </button>
                </div>
              </>
            ) : dialog.kind === 'delete' ? (
              <>
                <div className="dsh-exc-dialog-title">{tr('deleteTitle')}</div>
                <div className="dsh-exc-dialog-message">
                  {tr('deleteMessage', {
                    name: dialog.entry.name,
                    workspace: dialog.entry.rootTitle,
                  })}
                </div>
                {current && current.id === dialog.entry.id ? (
                  <div className="dsh-exc-dialog-message">{tr('deleteCurrentHint')}</div>
                ) : null}
                <div className="dsh-exc-dialog-hint">{dialog.entry.relPath}</div>
                {dialog.error ? <div className="dsh-exc-dialog-error">{dialog.error}</div> : null}
                <div className="dsh-exc-dialog-row">
                  <button type="button" className="dsh-exc-btn" autoFocus disabled={dialog.busy}
                    onClick={() => setDialog(null)}>
                    {tr('cancel')}
                  </button>
                  <button type="button" className="dsh-exc-btn dsh-exc-btn-danger"
                    disabled={dialog.busy} onClick={() => void submitDelete()}>
                    {tr('deleteButton')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="dsh-exc-dialog-title">{tr('conflictTitle')}</div>
                <div className="dsh-exc-dialog-message">{tr('conflictMessage')}</div>
                <div className="dsh-exc-dialog-hint">{current ? current.relPath : ''}</div>
                {dialog.error ? <div className="dsh-exc-dialog-error">{dialog.error}</div> : null}
                <div className="dsh-exc-dialog-row">
                  <button type="button" className="dsh-exc-btn" autoFocus
                    onClick={() => void overwriteAfterConflict()}>
                    {tr('overwrite')}
                  </button>
                  <button type="button" className="dsh-exc-btn dsh-exc-btn-primary"
                    onClick={() => void reloadAfterConflict()}>
                    {tr('reload')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function createIsland(container, bridge) {
  const root = createRoot(container)
  root.render(<App bridge={bridge} />)
  return {
    unmount() {
      try {
        root.unmount()
      } catch { /* already gone */ }
    },
  }
}
