/**
 * Module-table shell for the Excalidraw whiteboard plugin.
 *
 * The module id is the package name, substituted by `build.mjs` from
 * `../package.json`; renaming the package only requires rebuilding.
 *
 * Plain classic-script factory code: React comes from the browser module
 * table; the Excalidraw island bundle (own React instance, isolated root)
 * is concatenated below this file inside the factory scope as
 * `var __EXC_ISLAND__`.
 */
const React = require('react')
const h = React.createElement

const NS = 'excalidraw-board'

const DICTS = {
  en: {
    title: 'Whiteboard',
    back: 'Back to chat',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved',
    unsaved: 'Unsaved changes',
    ready: 'Ready',
    error: 'Error',
    new: 'New drawing',
    newTitle: 'New drawing',
    name: 'Name',
    namePlaceholder: 'Drawing name',
    workspace: 'Workspace',
    workspaceHint: 'Saved to {path}',
    drawings: 'Drawings',
    refresh: 'Refresh',
    loading: 'Loading…',
    empty: 'No drawings yet',
    emptyHint: 'Create one here, or let the agent draw in any workspace — it shows up automatically.',
    welcome: 'Select a drawing on the left, or create a new one.',
    searchPlaceholder: 'Search drawings',
    clearSearch: 'Clear search',
    noMatches: 'No matching drawings',
    delete: 'Delete',
    deleteTitle: 'Delete drawing',
    deleteMessage: 'Delete “{name}” permanently from {workspace}? The file is deleted from disk and cannot be restored.',
    deleteButton: 'Delete',
    cancel: 'Cancel',
    create: 'Create',
    createFailed: 'Could not create drawing',
    nameRequired: 'Enter a drawing name',
    noWorkspace: 'No workspace directory is available',
    newHere: 'New drawing in this workspace',
    discard: 'Discard changes',
    errorNotFound: 'The drawing file was moved or deleted',
    errorConflict: 'The file changed on disk',
    errorExists: 'A drawing with that name already exists',
    fileGone: '“{name}” was moved or deleted',
    fileGoneDirty: 'This file was moved or deleted while you have unsaved changes; copy the board to a new drawing before closing.',
    conflictTitle: 'The file changed on disk',
    conflictHint: 'The file changed on disk; choose reload or overwrite.',
    conflictMessage: 'An agent or another editor saved this drawing after you opened it. Reloading discards your unsaved changes; overwriting replaces the file with what is on your canvas.',
    reload: 'Reload',
    overwrite: 'Overwrite',
    deleteCurrentHint: 'This is the open drawing; unsaved changes will be discarded.',
    listFailed: 'Could not load drawings',
    openFailed: 'Could not open drawing',
    saveFailed: 'Save failed',
    deleteFailed: 'Delete failed',
    close: 'Dismiss',
    count: '{n} drawings',
    rootLabel: 'workspace root',
    reloaded: 'Updated from disk',
    kindWorkspace: 'Workspace',
    kindSession: 'Session folder',
    kindCustom: 'Custom folder',
    kindDefault: 'Default workspace',
    mountFailed: 'The whiteboard editor could not be loaded.',
    retry: 'Retry',
  },
  zh: {
    title: '白板',
    back: '返回对话',
    save: '保存',
    saving: '保存中…',
    saved: '已保存',
    unsaved: '有未保存更改',
    ready: '就绪',
    error: '出错',
    new: '新建画板',
    newTitle: '新建画板',
    name: '名称',
    namePlaceholder: '画板名称',
    workspace: '工作区',
    workspaceHint: '保存到 {path}',
    drawings: '画板列表',
    refresh: '刷新',
    loading: '加载中…',
    empty: '还没有画板',
    emptyHint: '新建一个，或让 Agent 在任意工作区绘制——文件会自动出现在这里。',
    welcome: '在左侧选择一个画板，或新建一个。',
    searchPlaceholder: '搜索画板',
    clearSearch: '清空搜索',
    noMatches: '没有匹配的画板',
    delete: '删除',
    deleteTitle: '删除画板',
    deleteMessage: '确定从 {workspace} 永久删除「{name}」吗？文件会从磁盘删除且无法恢复。',
    deleteButton: '删除',
    cancel: '取消',
    create: '新建',
    createFailed: '新建画板失败',
    nameRequired: '请输入画板名称',
    noWorkspace: '没有可用的工作区目录',
    newHere: '在此工作区新建画板',
    discard: '放弃更改',
    errorNotFound: '画板文件已被移动或删除',
    errorConflict: '文件已在磁盘上更新',
    errorExists: '同名画板已存在',
    fileGone: '「{name}」已被移动或删除',
    fileGoneDirty: '这个文件在你编辑期间被移动或删除；关闭前请把画板另存为新画板，否则未保存的更改会丢失。',
    conflictTitle: '文件已在磁盘上更新',
    conflictHint: '文件已在磁盘上更新，请选择重新加载或覆盖保存。',
    conflictMessage: '打开之后，Agent 或另一个编辑器保存了这个画板。重新加载会放弃你未保存的更改；覆盖保存会用手绘内容替换磁盘上的文件。',
    reload: '重新加载',
    overwrite: '覆盖保存',
    deleteCurrentHint: '这是当前打开的画板，未保存的更改会一并丢弃。',
    listFailed: '无法加载画板列表',
    openFailed: '无法打开画板',
    saveFailed: '保存失败',
    deleteFailed: '删除失败',
    close: '关闭',
    count: '{n} 个画板',
    rootLabel: '工作区根目录',
    reloaded: '已从磁盘更新',
    kindWorkspace: '工作区',
    kindSession: '会话目录',
    kindCustom: '自定义目录',
    kindDefault: '默认工作区',
    mountFailed: '白板编辑器加载失败。',
    retry: '重试',
  },
}

function PanelIcon(props) {
  const size = (props && typeof props.size === 'number' && props.size) || 20
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 36 36',
    fill: 'none',
    'aria-hidden': true,
    focusable: 'false',
    style: { display: 'block' },
  },
    h('rect', {
      x: 4.5, y: 6.5, width: 27, height: 19, rx: 3,
      stroke: 'currentColor', strokeWidth: 2.4,
    }),
    h('path', {
      d: 'M18 25.5v5M11.8 32l6.2-2 6.2 2',
      stroke: 'currentColor', strokeWidth: 2.4,
      strokeLinecap: 'round', strokeLinejoin: 'round',
    }),
    h('path', {
      d: 'M10.6 20.2l4.4-6.2 3.3 3.7 2.7-2.5 4.4 4.8',
      stroke: 'currentColor', strokeWidth: 2.2,
      strokeLinecap: 'round', strokeLinejoin: 'round',
    }),
  )
}

module.exports = {
  inject: ['slots', 'locale', 'theme', 'layout'],
  apply(ctx) {
    const report = (payload) => {
      try {
        fetch('/local/excalidraw/hello', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        }).catch(() => {})
      } catch { /* diagnostics only */ }
    }
    const listeners = { theme: new Set(), locale: new Set() }
    const notify = (kind) => {
      for (const listener of listeners[kind]) {
        try { listener() } catch { /* one bad subscriber must not break the rest */ }
      }
    }
    try {
      ctx.effect(() => ctx.locale.register(NS, DICTS), 'excalidraw-board: locale')
      const translate = ctx.locale.bind(NS)

      ctx.effect(
        () => ctx.on('theme/change', () => notify('theme')),
        'excalidraw-board: theme sync',
      )
      ctx.effect(
        () => ctx.on('locale/change', () => notify('locale')),
        'excalidraw-board: locale sync',
      )

      const bridge = {
        apiBase: '/local/excalidraw',
        t: (key) => {
          try {
            return translate(key)
          } catch {
            return key
          }
        },
        colorScheme: () => {
          try {
            return ctx.theme.getTheme().active.colorScheme === 'dark' ? 'dark' : 'light'
          } catch {
            return 'light'
          }
        },
        localeId: () => {
          try {
            return String(ctx.locale.getLocale().active || 'en')
          } catch {
            return 'en'
          }
        },
        onClose: () => {
          try {
            ctx.layout.selectPanel(null)
          } catch { /* layout unavailable */ }
        },
        onThemeChange: (listener) => {
          listeners.theme.add(listener)
          return () => listeners.theme.delete(listener)
        },
        onLocaleChange: (listener) => {
          listeners.locale.add(listener)
          return () => listeners.locale.delete(listener)
        },
      }

      function MainPanel() {
        const ref = React.useRef(null)
        const [failed, setFailed] = React.useState(false)
        const [attempt, setAttempt] = React.useState(0)
        React.useEffect(() => {
          const host = ref.current
          if (!host) return undefined
          if (typeof __EXC_ISLAND__ === 'undefined') {
            report({ ok: false, stage: 'mount', error: 'island bundle missing' })
            setFailed(true)
            return undefined
          }
          try {
            const island = __EXC_ISLAND__.createIsland(host, bridge)
            report({ ok: true, stage: 'mount' })
            return () => island.unmount()
          } catch (error) {
            report({ ok: false, stage: 'mount', error: String((error && error.message) || error) })
            setFailed(true)
            return undefined
          }
        }, [attempt])
        if (failed) {
          return h('div', {
            style: {
              height: '100%', width: '100%', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '24px',
              textAlign: 'center', boxSizing: 'border-box',
              color: 'var(--dsw-alias-label-secondary, inherit)', font: 'inherit',
            },
          },
          h('div', { style: { color: 'var(--dsw-alias-label-primary, inherit)', fontWeight: 600 } },
            bridge.t('mountFailed')),
          h('button', {
            type: 'button',
            onClick: () => {
              setFailed(false)
              setAttempt((value) => value + 1)
            },
            style: {
              height: '28px', padding: '0 12px', borderRadius: '6px', cursor: 'pointer',
              border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.35))',
              background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.14))',
              color: 'var(--dsw-alias-label-primary, inherit)', font: 'inherit',
            },
          }, bridge.t('retry')))
        }
        return h('div', {
          ref,
          style: { height: '100%', width: '100%', minHeight: 0, overflow: 'hidden' },
        })
      }

      ctx.effect(
        () => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
          { name: 'sidebar.panellist', id: 'excalidraw', order: 30, label: () => bridge.t('title') },
          PanelIcon,
        )),
        'excalidraw-board: panel icon',
      )
      ctx.effect(
        () => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'excalidraw' }, MainPanel)),
        'excalidraw-board: panel',
      )
      report({ ok: true })
    } catch (error) {
      report({ ok: false, stage: 'apply', error: String((error && error.message) || error) })
      throw error
    }
  },
}
