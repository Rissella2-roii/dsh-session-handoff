/**
 * Client half of the session-handoff bundle.
 *
 * - Adds a `导出会话` chip to the composer tool row, right of the permission
 *   control (the `conversation.input.left` seat). It opens a small two-choice
 *   menu: export into a new session with the handoff instruction already in the
 *   composer, or export only.
 * - Adds a sidebar-foot `历史会话` row above the shipped archived-sessions row
 *   (`sidebar.footer.action`, order 40 against its 50) that opens a frame-wide
 *   list of stored handoffs, with a gear for the export folder.
 *
 * The menu and the dialogs render in `shell.overlay`, so a docked composer, the
 * sidebar's scroll containers, or a transformed ancestor cannot clip them.
 * Only React and browser APIs are used: a bundle cannot import Harness Client
 * packages.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-handoff',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace owned by this bundle. */
    const NS = 'sessionHandoff'

    /** Host route registered by this bundle's Host half. */
    const ROUTE = '/plugins/dsh-session-handoff'

    /** Accepted absolute-path form for the export folder field. */
    const ABSOLUTE_PATH = /^(?:[A-Za-z]:[\\/]|\\\\|\/)/u

    const zh = {
      'trigger.label': '导出会话',
      'trigger.aria': '导出当前会话',
      'menu.title': '导出会话',
      'menu.new': '立即导出到新会话',
      'menu.newDesc': '总结当前会话，打开新会话并填好交接指令，停在输入框',
      'menu.save': '直接导出',
      'menu.saveDesc': '把交接文件保存到 dsh-history 目录，并记录到侧栏「历史会话」',
      'menu.working': '正在导出…',
      'footer.label': '历史会话',
      'footer.aria': '查看导出的历史会话',
      'list.title': '历史会话',
      'list.description': '这些会话已经被导出成交接文档。可以开启到新会话继续，或从磁盘彻底删除。',
      'list.empty': '还没有导出的会话。',
      'list.loading': '正在读取…',
      'list.count': '共 {count} 个',
      'list.open': '开启',
      'list.delete': '彻底删除',
      'list.openAria': '在新会话中开启「{title}」',
      'list.deleteAria': '彻底删除「{title}」',
      'list.untitled': '未命名会话',
      'list.settings': '保存位置设置',
      'settings.title': '保存位置',
      'settings.description': '交接文档会直接写入这个文件夹，导出时不再询问。修改只影响之后的导出，已有的历史会话仍留在原位置。',
      'settings.label': '文件夹路径',
      'settings.browse': '浏览…',
      'settings.reset': '恢复默认',
      'settings.defaultHint': '默认：{path}',
      'settings.save': '保存',
      'settings.cancel': '取消',
      'settings.saved': '保存位置已更新',
      'settings.invalid': '请填写绝对路径，例如 {path}',
      'confirm.title': '彻底删除这条历史会话？',
      'confirm.desc': '将永久删除「{title}」的交接文档，此操作无法撤销。',
      'confirm.pending': '正在删除…',
      'confirm.delete': '彻底删除',
      'confirm.cancel': '取消',
      'dialog.close': '关闭',
      'toast.saved': '已成功保存',
      'toast.deleted': '已彻底删除「{title}」',
      'error.load': '读取失败',
      'error.export': '导出失败',
      'error.open': '开启失败',
      'error.delete': '删除失败',
      'error.settings': '读取保存位置失败',
      'error.saveSettings': '更新保存位置失败',
      'error.pick': '打开文件夹选择器失败',
    }

    const en = {
      'trigger.label': 'Export session',
      'trigger.aria': 'Export the current session',
      'menu.title': 'Export session',
      'menu.new': 'Open in a new session',
      'menu.newDesc': 'Summarize this session, open a new one with the handoff instruction in the composer',
      'menu.save': 'Export only',
      'menu.saveDesc': 'Save the handoff into the dsh-history folder and record it under “Session history”',
      'menu.working': 'Exporting…',
      'footer.label': 'Session history',
      'footer.aria': 'View exported session handoffs',
      'list.title': 'Session history',
      'list.description': 'These sessions were exported as handoff documents. Open one in a new conversation, or delete it from disk.',
      'list.empty': 'No exported handoffs yet.',
      'list.loading': 'Loading…',
      'list.count': '{count} total',
      'list.open': 'Open',
      'list.delete': 'Delete',
      'list.openAria': 'Open "{title}" in a new session',
      'list.deleteAria': 'Delete "{title}" permanently',
      'list.untitled': 'Untitled session',
      'list.settings': 'Export folder settings',
      'settings.title': 'Export folder',
      'settings.description': 'Handoffs are written straight into this folder without asking. Changing it affects later exports only; existing history stays where it is.',
      'settings.label': 'Folder path',
      'settings.browse': 'Browse…',
      'settings.reset': 'Use default',
      'settings.defaultHint': 'Default: {path}',
      'settings.save': 'Save',
      'settings.cancel': 'Cancel',
      'settings.saved': 'Export folder updated',
      'settings.invalid': 'Enter an absolute path, for example {path}',
      'confirm.title': 'Delete this handoff permanently?',
      'confirm.desc': 'This removes the handoff document for "{title}" from disk. It cannot be undone.',
      'confirm.pending': 'Deleting…',
      'confirm.delete': 'Delete permanently',
      'confirm.cancel': 'Cancel',
      'dialog.close': 'Close',
      'toast.saved': 'Saved successfully',
      'toast.deleted': 'Deleted "{title}" permanently',
      'error.load': 'Load failed',
      'error.export': 'Export failed',
      'error.open': 'Open failed',
      'error.delete': 'Delete failed',
      'error.settings': 'Could not read the export folder',
      'error.saveSettings': 'Could not update the export folder',
      'error.pick': 'Could not open the folder picker',
    }

    const CSS = `
.sdh-trigger-wrap { display: inline-flex; align-items: center; }
.sdh-trigger {
  display: inline-flex; align-items: center; gap: 4px; max-width: 200px; height: 28px;
  padding: 0 4px 0 8px; border: none; border-radius: var(--dsw-radius-sm, 8px);
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
  font-family: inherit; font-size: 13px; line-height: 20px; font-weight: 500;
  transition: background-color 120ms ease, color 120ms ease;
}
@media (hover: hover) { .sdh-trigger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }
.sdh-trigger:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
.sdh-trigger:disabled { color: var(--dsw-alias-label-dimmed); cursor: default; }
.sdh-trigger-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 16px; height: 16px; }
.sdh-trigger-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sdh-chevron { display: inline-flex; flex: none; color: var(--dsw-alias-label-caption); }
@container (max-width: 460px) { .sdh-trigger .sdh-trigger-label { display: none; } }
.sdh-footer-button {
  display: flex; align-items: center; gap: 8px; width: 100%; height: 28px; padding: 0 8px;
  border: none; border-radius: 7px; background: transparent; cursor: pointer;
  font-family: inherit; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary);
  transition: background-color 120ms ease, color 120ms ease;
}
@media (hover: hover) { .sdh-footer-button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); } }
.sdh-footer-button:focus-visible { outline: none; background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.sdh-footer-button[data-rail] { width: 28px; height: 28px; padding: 0; justify-content: center; }
.sdh-footer-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 16px; height: 16px; }
.sdh-footer-label { flex: 1; min-width: 0; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.sdh-layer { position: fixed; inset: 0; z-index: 1000; }
.sdh-layer-mask { position: absolute; inset: 0; }
@keyframes sdh-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes sdh-rise-in {
  from { opacity: 0; transform: translateY(6px) scale(0.99); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .sdh-menu, .sdh-modal, .sdh-modal-mask { animation: none !important; transition: none !important; }
}
.sdh-menu {
  position: absolute; box-sizing: border-box; padding: 4px; width: 300px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-prominent);
  animation: sdh-rise-in 130ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.sdh-menu-entry {
  display: flex; flex-direction: column; gap: 2px; width: 100%; box-sizing: border-box;
  padding: 8px 10px; border: none; border-radius: 7px; background: transparent;
  color: var(--dsw-alias-label-primary); text-align: left; cursor: pointer;
  font-family: inherit; font-size: 13px; line-height: 18px;
  transition: background-color 120ms ease;
}
@media (hover: hover) { .sdh-menu-entry:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }
.sdh-menu-entry:disabled { opacity: 0.5; cursor: default; }
.sdh-menu-title { font-weight: 500; color: var(--dsw-alias-label-primary); }
.sdh-menu-desc { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 16px; }
.sdh-modal-root { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 24px; }
.sdh-modal-mask {
  position: absolute; inset: 0; background: var(--dsw-alias-bg-mask-1); backdrop-filter: var(--dsw-mask-blur);
  animation: sdh-fade-in 150ms ease;
}
.sdh-modal {
  position: relative; z-index: 1; display: flex; flex-direction: column; width: min(480px, 100%); max-height: 72vh;
  overflow: hidden; border: none; border-radius: 16px; background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-prominent); outline: none;
  animation: sdh-rise-in 170ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
/* The history list and its folder settings share one panel geometry. */
.sdh-modal-panel { width: min(520px, 100%); height: 360px; }
.sdh-modal-panel .sdh-modal-body { flex: 1 1 auto; }
.sdh-modal-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 20px 14px 10px 24px; }
.sdh-modal-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.sdh-header-actions { display: flex; align-items: center; gap: 4px; flex: none; }
.sdh-modal-close {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; padding: 0; border: none; border-radius: 7px; background: transparent;
  color: var(--dsw-alias-label-secondary); cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
@media (hover: hover) { .sdh-modal-close:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); } }
.sdh-modal-close:disabled { opacity: 0.4; cursor: default; }
.sdh-modal-description { margin: 0; padding: 0 24px; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); }
.sdh-modal-body { display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; margin-top: 16px; padding: 0 24px; }
.sdh-modal-footer { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 20px 24px 24px; }
.sdh-button {
  display: inline-flex; align-items: center; justify-content: center; height: 28px; padding: 0 10px;
  border: 0.5px solid transparent; border-radius: 7px; background: transparent; cursor: pointer;
  font-family: inherit; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary);
  box-shadow: inset 0 0 0 0.5px var(--dsw-alias-border-l3);
  transition: background-color 120ms ease, color 120ms ease;
}
@media (hover: hover) { .sdh-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }
.sdh-button:disabled { opacity: 0.4; cursor: default; }
.sdh-button-danger { color: var(--dsw-alias-state-error-primary); }
.sdh-button-danger:not(:disabled):hover { background: var(--dsw-alias-interactive-bg-hover-danger); }
.sdh-note { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.sdh-error { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); word-break: break-word; }
.sdh-input-row { display: flex; align-items: center; gap: 8px; padding: 6px 0; }
.sdh-input {
  flex: 1 1 auto; min-width: 0; box-sizing: border-box; height: 28px; padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l3); border-radius: 7px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-family: inherit; font-size: 12px; line-height: 18px;
}
.sdh-input:focus { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
.sdh-rows { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
.sdh-row { display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 4px 8px; border-radius: 7px;
  transition: background-color 120ms ease; }
@media (hover: hover) { .sdh-row:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.sdh-row-text { display: flex; flex-direction: column; flex: 1; min-width: 0; gap: 2px; }
.sdh-row-title { overflow: hidden; font-size: 13px; line-height: 18px; color: var(--dsw-alias-label-caption); text-overflow: ellipsis; white-space: nowrap; }
.sdh-row-meta { overflow: hidden; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); text-overflow: ellipsis; white-space: nowrap; }
.sdh-row-actions { flex: none; display: flex; align-items: center; gap: 6px; }
`

    /** Minimal external store shared by the buttons and the overlay. */
    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        set: (next) => {
          value = next
          for (const listener of [...listeners]) listener()
        },
      }
    }

    function useStore(store) {
      return React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
    }

    // ---- 16px stroke glyphs in the shipped icon style ----

    function ExportGlyph({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M8 9.6V2.9', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { d: 'M5.5 5.4 8 2.9l2.5 2.5', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M3.2 9.6v2.2c0 .55.45 1 1 1h7.6c.55 0 1-.45 1-1V9.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }))
    }

    function HistoryGlyph({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2.8 8a5.2 5.2 0 1 0 1.55-3.68', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { d: 'M2.6 2.9v2.6h2.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M8 5.1V8.2l2.1 1.3', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }))
    }

    function ChevronGlyph({ size = 12 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4.2 6.4 8 10.2l3.8-3.8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function DownloadGlyph({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M8 2.9v6.7', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { d: 'M5.5 7.1 8 9.6l2.5-2.5', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M3.2 9.6v2.2c0 .55.45 1 1 1h7.6c.55 0 1-.45 1-1V9.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }))
    }

    function GearGlyph({ size = 16 }) {
      const ticks = [
        'M8 2v1.7', 'M8 12.3V14', 'M2 8h1.7', 'M12.3 8H14',
        'M3.76 3.76l1.2 1.2', 'M11.04 11.04l1.2 1.2',
        'M12.24 3.76l-1.2 1.2', 'M4.96 11.04l-1.2 1.2',
      ]
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 8, cy: 8, r: 4.3, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('circle', { cx: 8, cy: 8, r: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('path', { d: ticks.join(''), stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }))
    }

    function CloseGlyph({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }))
    }

    /** Frame-wide dialog: Escape closes, the mask closes, focus moves in. */
    function Dialog({ title, description, children, footer, onClose, busy, closeLabel, extraActions, size }) {
      const dialogRef = React.useRef(null)
      React.useEffect(() => {
        if (dialogRef.current !== null) dialogRef.current.focus()
      }, [])
      React.useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || busy) return
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => {
          window.removeEventListener('keydown', onKeyDown, true)
        }
      }, [busy, onClose])
      return h('div', { className: 'sdh-modal-root' },
        h('div', { className: 'sdh-modal-mask', onClick: busy ? undefined : onClose }),
        h('div', {
          ref: dialogRef,
          className: size === 'panel' ? 'sdh-modal sdh-modal-panel' : 'sdh-modal',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': title,
          tabIndex: -1,
        },
        h('div', { className: 'sdh-modal-header' },
          h('h2', { className: 'sdh-modal-title' }, title),
          h('div', { className: 'sdh-header-actions' },
            extraActions === undefined ? null : extraActions,
            h('button', {
              type: 'button', className: 'sdh-modal-close', 'aria-label': closeLabel,
              title: closeLabel, disabled: busy, onClick: onClose,
            }, h(CloseGlyph, { size: 16 })))),
        description === undefined ? null : h('p', { className: 'sdh-modal-description' }, description),
        h('div', { className: 'sdh-modal-body' }, children),
        h('div', { className: 'sdh-modal-footer' }, footer)))
    }

    function formatTime(value) {
      const date = new Date(typeof value === 'string' ? value : String(value))
      if (Number.isNaN(date.getTime())) return ''
      try {
        return date.toLocaleString()
      } catch {
        return date.toISOString()
      }
    }

    function formatBytes(value) {
      const bytes = Number(value)
      if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
      if (bytes < 1024) return `${String(Math.round(bytes))} B`
      if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 102.4) / 10)} KB`
      return `${String(Math.round(bytes / 104857.6) / 10)} MB`
    }

    function describe(error) {
      if (error === null || error === undefined) return 'unknown error'
      if (typeof error === 'string') return error
      if (typeof error.message === 'string' && error.message !== '') return error.message
      if (typeof error.code === 'string') return error.code
      try {
        return JSON.stringify(error)
      } catch {
        return String(error)
      }
    }

    async function readJson(response) {
      const text = await response.text()
      try {
        return JSON.parse(text)
      } catch {
        return { ok: false, error: { code: 'bad-response', message: `HTTP ${String(response.status)}: ${text.slice(0, 200)}` } }
      }
    }

    async function callHost(payload) {
      const response = await fetch(ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store',
        credentials: 'same-origin',
      })
      return await readJson(response)
    }

    async function listHandoffsFromHost() {
      const response = await fetch(ROUTE, { method: 'GET', cache: 'no-store', credentials: 'same-origin' })
      return await readJson(response)
    }

    /**
     * Draft text the new session starts with. The handoff file already exists on
     * disk, so the composer only needs to name it.
     * @param item - stored handoff metadata.
     */
    function buildDraftPrompt(item) {
      const location = typeof item?.path === 'string' ? item.path : ''
      return [
        `这是上一个会话的交接文档，保存在 ${location}。`,
        '请先用读取工具打开这个文件并通读交接内容，然后按文档里的「下一步」继续工作，不需要再向我确认背景。',
        '如果文档描述与当前工作目录的实际情况不一致，请先核对再继续，并在回复里说明差异。',
      ].join('\n\n')
    }

    /**
     * Open a new session with the handoff instruction already in its composer,
     * stopped before sending.
     * @param ctx - plugin context.
     * @param item - stored handoff metadata.
     */
    function openHandoffInNewSession(ctx, item) {
      const workspaceId = typeof item?.workspaceId === 'string' && item.workspaceId !== '' ? item.workspaceId : undefined
      const options = { prompt: buildDraftPrompt(item), whenDraftExists: 'replace' }
      try {
        ctx.uiWorkspace.startSession(workspaceId, options)
      } catch {
        // A Workspace that no longer exists must not block the handoff.
        ctx.uiWorkspace.startSession(undefined, options)
      }
    }

    function apply(ctx) {
      const state = createStore({
        view: 'none',
        anchor: null,
        sessionId: '',
        items: null,
        loading: false,
        directory: '',
        defaultDirectory: '',
        draftDirectory: '',
        target: null,
        busy: false,
        error: '',
      })

      const update = (changes) => {
        state.set({ ...state.getSnapshot(), ...changes })
      }

      ctx.effect(() => {
        const tag = document.createElement('style')
        tag.dataset.plugin = 'dsh-session-handoff'
        tag.textContent = CSS
        document.head.appendChild(tag)
        return () => {
          tag.remove()
        }
      }, 'session-handoff: styles')

      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-handoff: dictionaries')

      const t = ctx.locale.bind(NS)
      const text = (key, vars) => t(key, vars)

      const notify = (message, success) => {
        try {
          ctx.contextMenus.notify(message, success)
        } catch {
          /* the action itself already succeeded */
        }
      }

      const close = () => {
        state.set({
          view: 'none',
          anchor: null,
          sessionId: '',
          items: null,
          loading: false,
          directory: '',
          defaultDirectory: '',
          draftDirectory: '',
          target: null,
          busy: false,
          error: '',
        })
      }

      const openExportMenu = (sessionId, element) => {
        const rect = element === undefined || element === null ? null : element.getBoundingClientRect()
        state.set({
          view: 'export',
          anchor: rect === null ? null : { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
          sessionId: typeof sessionId === 'string' ? sessionId : '',
          items: null,
          loading: false,
          directory: '',
          defaultDirectory: '',
          draftDirectory: '',
          target: null,
          busy: false,
          error: '',
        })
      }

      const loadHistory = async () => {
        update({ loading: true, error: '' })
        try {
          const listed = await listHandoffsFromHost()
          if (!listed.ok) throw new Error(describe(listed.error))
          update({
            loading: false,
            items: Array.isArray(listed.items) ? listed.items : [],
            directory: typeof listed.directory === 'string' ? listed.directory : '',
            defaultDirectory: typeof listed.defaultDirectory === 'string' ? listed.defaultDirectory : '',
          })
        } catch (error) {
          update({ loading: false, items: [], error: `${text('error.load')}: ${describe(error)}` })
        }
      }

      const openHistory = async () => {
        state.set({
          view: 'history',
          anchor: null,
          sessionId: '',
          items: null,
          loading: true,
          directory: '',
          defaultDirectory: '',
          draftDirectory: '',
          target: null,
          busy: false,
          error: '',
        })
        await loadHistory()
      }

      const runExport = async (mode) => {
        if (state.getSnapshot().busy) return
        const sessionId = state.getSnapshot().sessionId
        if (sessionId === '') {
          update({ error: text('error.export') })
          return
        }
        update({ busy: true, error: '' })
        let exported
        try {
          exported = await callHost({ action: 'export', sessionId })
          if (!exported.ok) throw new Error(describe(exported.error))
        } catch (error) {
          update({ busy: false, error: `${text('error.export')}: ${describe(error)}` })
          return
        }
        const item = exported.item
        if (mode !== 'new') {
          // The Host already wrote the file; the toast just confirms it.
          close()
          notify(text('toast.saved'), true)
          return
        }
        close()
        try {
          openHandoffInNewSession(ctx, item)
        } catch (error) {
          notify(`${text('error.open')}: ${describe(error)}`, false)
        }
      }

      const openStored = async (item) => {
        if (state.getSnapshot().busy) return
        update({ busy: true, error: '' })
        try {
          const stored = await callHost({ action: 'read', id: item.id })
          if (!stored.ok) throw new Error(describe(stored.error))
          close()
          openHandoffInNewSession(ctx, stored.item)
        } catch (error) {
          update({ busy: false, error: `${text('error.open')}: ${describe(error)}` })
        }
      }

      const askDelete = (item) => {
        if (state.getSnapshot().busy) return
        update({ target: item, error: '' })
      }

      const cancelDelete = () => {
        update({ target: null, error: '' })
      }

      const deleteStored = async () => {
        const target = state.getSnapshot().target
        if (target === null || state.getSnapshot().busy) return
        update({ busy: true, error: '' })
        try {
          const removed = await callHost({ action: 'delete', id: target.id })
          if (!removed.ok) throw new Error(describe(removed.error))
          const remaining = (state.getSnapshot().items ?? []).filter(candidate => candidate.id !== target.id)
          update({ target: null, busy: false, items: remaining })
          notify(text('toast.deleted', { title: target.title }), true)
        } catch (error) {
          update({ busy: false, error: `${text('error.delete')}: ${describe(error)}` })
        }
      }

      const openSettings = async () => {
        update({ view: 'settings', busy: true, error: '' })
        try {
          const current = await callHost({ action: 'settings' })
          if (!current.ok) throw new Error(describe(current.error))
          const directory = typeof current.directory === 'string' ? current.directory : ''
          const defaultDirectory = typeof current.defaultDirectory === 'string' ? current.defaultDirectory : ''
          update({ busy: false, directory, defaultDirectory, draftDirectory: directory })
        } catch (error) {
          update({ busy: false, error: `${text('error.settings')}: ${describe(error)}` })
        }
      }

      const cancelSettings = () => {
        update({ view: 'history', error: '', target: null, busy: false })
      }

      const setDraftDirectory = (value) => {
        update({ draftDirectory: typeof value === 'string' ? value : '' })
      }

      const resetDirectory = () => {
        update({ draftDirectory: state.getSnapshot().defaultDirectory, error: '' })
      }

      const browseDirectory = async () => {
        try {
          const picked = await ctx.uiWorkspace.pickDirectory()
          if (typeof picked === 'string' && picked !== '') update({ draftDirectory: picked, error: '' })
        } catch (error) {
          update({ error: `${text('error.pick')}: ${describe(error)}` })
        }
      }

      const saveSettings = async () => {
        if (state.getSnapshot().busy) return
        const directory = state.getSnapshot().draftDirectory.trim()
        if (!ABSOLUTE_PATH.test(directory)) {
          update({ error: text('settings.invalid', { path: state.getSnapshot().defaultDirectory }) })
          return
        }
        update({ busy: true, error: '' })
        try {
          const saved = await callHost({ action: 'save-settings', directory })
          if (!saved.ok) throw new Error(describe(saved.error))
          update({ view: 'history', busy: false, directory: saved.directory, draftDirectory: saved.directory })
          notify(text('settings.saved'), true)
          await loadHistory()
        } catch (error) {
          update({ busy: false, error: `${text('error.saveSettings')}: ${describe(error)}` })
        }
      }

      ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left',
        id: 'session-handoff.export',
        order: 10,
        locale: NS,
        inject: () => ({ openExportMenu, state }),
      }, ExportTrigger))

      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action',
        id: 'session-handoff.history',
        order: 40,
        locale: NS,
        inject: () => ({ openHistory }),
      }, HistoryFooterButton))

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'session-handoff.overlay',
        order: 61,
        locale: NS,
        inject: () => ({
          state,
          runExport,
          openStored,
          askDelete,
          cancelDelete,
          deleteStored,
          openSettings,
          cancelSettings,
          saveSettings,
          setDraftDirectory,
          resetDirectory,
          browseDirectory,
          close,
        }),
      }, HandoffOverlay))
    }

    /** Composer tool-row chip: opens the two-choice export menu. */
    function ExportTrigger({ sessionId, openExportMenu, state, t }) {
      const status = useStore(state)
      const busy = status.view === 'export' && status.busy === true
      return h('span', { className: 'sdh-trigger-wrap' },
        h('button', {
          type: 'button',
          className: 'sdh-trigger',
          'aria-label': t('trigger.aria'),
          'aria-haspopup': 'menu',
          'aria-expanded': status.view === 'export',
          title: status.view === 'export' ? undefined : t('trigger.aria'),
          disabled: busy,
          onMouseDown: event => event.preventDefault(),
          onClick: event => openExportMenu(sessionId, event.currentTarget),
        },
        h('span', { className: 'sdh-trigger-icon' }, h(ExportGlyph, { size: 14 })),
        h('span', { className: 'sdh-trigger-label' }, t(busy ? 'menu.working' : 'trigger.label')),
        h('span', { className: 'sdh-chevron' }, h(ChevronGlyph, { size: 12 }))))
    }

    /** Sidebar-foot row above the archived-sessions action. */
    function HistoryFooterButton({ wide, openHistory, t }) {
      return h('button', {
        type: 'button',
        className: 'sdh-footer-button',
        'data-rail': wide ? undefined : '',
        'aria-label': t('footer.aria'),
        title: wide ? undefined : t('footer.aria'),
        onClick: () => {
          void openHistory()
        },
      },
      h('span', { className: 'sdh-footer-icon' }, h(HistoryGlyph, { size: wide ? 16 : 18 })),
      wide ? h('span', { className: 'sdh-footer-label' }, t('footer.label')) : null)
    }

    /**
     * Frame-wide surfaces: the export menu, the history list, the folder
     * settings, and the delete confirmation.
     */
    function HandoffOverlay({
      state: store,
      runExport,
      openStored,
      askDelete,
      cancelDelete,
      deleteStored,
      openSettings,
      cancelSettings,
      saveSettings,
      setDraftDirectory,
      resetDirectory,
      browseDirectory,
      close,
      t,
    }) {
      const state = useStore(store)

      React.useEffect(() => {
        if (state.view !== 'export') return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || state.busy) return
          event.stopPropagation()
          close()
        }
        // The menu position is captured when it opens, so any viewport change
        // dismisses it instead of leaving it detached from the chip.
        const onViewportChange = () => {
          if (state.busy) return
          close()
        }
        window.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('resize', onViewportChange)
        window.addEventListener('scroll', onViewportChange, true)
        return () => {
          window.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('resize', onViewportChange)
          window.removeEventListener('scroll', onViewportChange, true)
        }
      }, [state.view, state.busy])

      if (state.view === 'none') return null

      if (state.view === 'export') {
        const anchor = state.anchor
        const width = Math.min(300, Math.max(220, window.innerWidth - 16))
        const left = anchor === null
          ? Math.max(8, window.innerWidth - width - 16)
          : Math.min(Math.max(8, anchor.left), Math.max(8, window.innerWidth - width - 8))
        const bottom = anchor === null ? 80 : Math.max(8, window.innerHeight - anchor.top + 8)
        return h('div', { className: 'sdh-layer' },
          h('div', { className: 'sdh-layer-mask', onClick: state.busy ? undefined : close }),
          h('div', {
            className: 'sdh-menu',
            role: 'menu',
            'aria-label': t('menu.title'),
            style: { left: `${String(left)}px`, bottom: `${String(bottom)}px`, width: `${String(width)}px` },
          },
          h('button', {
            type: 'button', className: 'sdh-menu-entry', role: 'menuitem',
            disabled: state.busy, onClick: () => { void runExport('new') },
          },
          h('span', { className: 'sdh-menu-title' }, state.busy ? t('menu.working') : t('menu.new')),
          h('span', { className: 'sdh-menu-desc' }, t('menu.newDesc'))),
          h('button', {
            type: 'button', className: 'sdh-menu-entry', role: 'menuitem',
            disabled: state.busy, onClick: () => { void runExport('save') },
          },
          h('span', { className: 'sdh-menu-title' }, t('menu.save')),
          h('span', { className: 'sdh-menu-desc' }, t('menu.saveDesc'))),
          state.error === '' ? null : h('p', { className: 'sdh-error', role: 'alert', style: { padding: '4px 10px' } }, state.error)))
      }

      if (state.view === 'settings') {
        return h(Dialog, {
          title: t('settings.title'),
          description: t('settings.description'),
          onClose: cancelSettings,
          closeLabel: t('dialog.close'),
          busy: false,
          size: 'panel',
          footer: [
            h('button', {
              key: 'reset', type: 'button', className: 'sdh-button',
              style: { marginRight: 'auto' }, disabled: state.busy,
              onClick: resetDirectory,
            }, t('settings.reset')),
            h('button', {
              key: 'cancel', type: 'button', className: 'sdh-button', disabled: state.busy, onClick: cancelSettings,
            }, t('settings.cancel')),
            h('button', {
              key: 'save', type: 'button', className: 'sdh-button', disabled: state.busy,
              onClick: () => { void saveSettings() },
            }, t('settings.save')),
          ],
        },
        state.busy ? h('p', { key: 'loading', className: 'sdh-note' }, t('list.loading')) : null,
        h('div', { key: 'field', className: 'sdh-input-row' },
          h('input', {
            className: 'sdh-input',
            type: 'text',
            value: state.draftDirectory,
            spellCheck: false,
            'aria-label': t('settings.label'),
            placeholder: state.defaultDirectory,
            onChange: event => setDraftDirectory(event.target.value),
          }),
          h('button', {
            type: 'button', className: 'sdh-button', disabled: state.busy,
            onClick: () => { void browseDirectory() },
          }, t('settings.browse'))),
        state.defaultDirectory === '' ? null : h('p', {
          key: 'default', className: 'sdh-note',
        }, t('settings.defaultHint', { path: state.defaultDirectory })),
        state.error === '' ? null : h('p', { key: 'error', className: 'sdh-error', role: 'alert' }, state.error))
      }

      if (state.target !== null) {
        return h(Dialog, {
          title: t('confirm.title'),
          description: t('confirm.desc', { title: state.target.title }),
          onClose: cancelDelete,
          closeLabel: t('dialog.close'),
          busy: false,
          footer: [
            h('button', {
              key: 'cancel', type: 'button', className: 'sdh-button', onClick: cancelDelete,
            }, t('confirm.cancel')),
            h('button', {
              key: 'confirm', type: 'button', className: 'sdh-button sdh-button-danger',
              disabled: state.busy, onClick: () => { void deleteStored() },
            }, t('confirm.delete')),
          ],
        },
        state.busy ? h('p', { key: 'status', className: 'sdh-note', role: 'status' }, t('confirm.pending')) : null,
        state.error === '' ? null : h('p', { key: 'error', className: 'sdh-error', role: 'alert' }, state.error))
      }

      const items = state.items ?? []
      return h(Dialog, {
        title: t('list.title'),
        description: t('list.description'),
        onClose: close,
        closeLabel: t('dialog.close'),
        busy: false,
        size: 'panel',
        extraActions: h('button', {
          type: 'button',
          className: 'sdh-modal-close',
          'aria-label': t('list.settings'),
          title: t('list.settings'),
          disabled: state.busy,
          onClick: () => { void openSettings() },
        }, h(GearGlyph, { size: 16 })),
        footer: [
          h('span', { key: 'count', className: 'sdh-note', style: { marginRight: 'auto' } },
            t('list.count', { count: items.length })),
          h('button', { key: 'close', type: 'button', className: 'sdh-button', onClick: close }, t('dialog.close')),
        ],
      },
      state.error === '' ? null : h('p', { key: 'error', className: 'sdh-error', role: 'alert' }, state.error),
      state.loading ? h('p', { key: 'loading', className: 'sdh-note' }, t('list.loading')) : null,
      !state.loading && items.length === 0
        ? h('p', { key: 'empty', className: 'sdh-note' }, t('list.empty'))
        : null,
      items.length === 0 ? null : h('ul', { key: 'rows', className: 'sdh-rows' }, items.map(item => h(HandoffRow, {
        key: item.id,
        item,
        busy: state.busy,
        onOpen: () => { void openStored(item) },
        onDelete: () => askDelete(item),
        t,
      }))))
    }

    /** One stored handoff: title, export time and size, then its two actions. */
    function HandoffRow({ item, busy, onOpen, onDelete, t }) {
      const title = typeof item.title === 'string' && item.title.trim() !== '' ? item.title.trim() : t('list.untitled')
      const meta = [formatTime(item.createdAt), formatBytes(item.bytes)].filter(part => part !== '').join(' \u00b7 ')
      return h('li', { className: 'sdh-row', 'data-handoff-id': item.id },
        h('div', { className: 'sdh-row-text' },
          h('span', { className: 'sdh-row-title', title }, title),
          meta === '' ? null : h('span', { className: 'sdh-row-meta' }, meta)),
        h('div', { className: 'sdh-row-actions' },
          h('button', {
            type: 'button',
            className: 'sdh-button',
            disabled: busy,
            'aria-label': t('list.openAria', { title }),
            onClick: onOpen,
          }, h('span', { style: { display: 'inline-flex', marginRight: '4px' } }, h(DownloadGlyph, { size: 12 })), t('list.open')),
          h('button', {
            type: 'button',
            className: 'sdh-button sdh-button-danger',
            disabled: busy,
            'aria-label': t('list.deleteAria', { title }),
            onClick: onDelete,
          }, t('list.delete'))))
    }

    return {
      inject: ['slots', 'locale', 'contextMenus', 'uiWorkspace'],
      apply,
    }
  },
})
