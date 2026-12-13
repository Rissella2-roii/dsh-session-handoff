/**
 * Host half of the session-handoff bundle.
 *
 * Owns one authenticated exact route that renders a Session log into a
 * self-contained handoff document, stores it under the fixed `dsh-history`
 * folder,
 * and serves the stored list to the browser half. The route mutates nothing in
 * any Session: it is a detached export observation.
 */

import { buildHandoffDocument, latestTitle } from './handoff.js'
import {
  defaultHandoffDirectory,
  deleteHandoff,
  handoffDirectory,
  handoffFileName,
  isAbsoluteDirectory,
  listHandoffs,
  newHandoffId,
  readHandoff,
  saveHandoff,
  saveHandoffDirectory,
} from './store.js'

/** Exact document-relative route the browser half calls. */
export const HANDOFF_ROUTE = '/plugins/dsh-session-handoff'

/** Largest JSON request body this route accepts. */
const MAX_BODY_BYTES = 64 * 1024

export const name = 'session-handoff'

/** The route needs Connection's authenticated Fetch channel. */
export const inject = ['connection']

/**
 * Register the handoff route.
 * @param ctx - Host context carrying Connection.
 */
export function apply(ctx) {
  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: HANDOFF_ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: request => handleRequest(ctx, request),
    })
    return () => {
      void dispose()
    }
  }, 'session-handoff: route')
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function failure(code, message, status = 200) {
  return json({ ok: false, error: { code, message } }, status)
}

function messageOf(error) {
  if (error instanceof Error && error.message !== '') return error.message
  return String(error)
}

/**
 * Resolve the registered Workspace a Session belongs to.
 * @param ctx - Host context.
 * @param sessionId - source Session id.
 * @returns the Workspace id, or an empty string when the Session is ungrouped.
 */
function resolveWorkspaceId(ctx, sessionId) {
  const registry = ctx.get('workspaceRegistry')
  if (registry === undefined) return ''
  try {
    const workspace = registry.list().find(candidate => Array.isArray(candidate.sessionIds)
      && candidate.sessionIds.includes(sessionId))
    return typeof workspace?.id === 'string' ? workspace.id : ''
  } catch {
    return ''
  }
}

/**
 * Render and store one Session handoff.
 * @param ctx - Host context.
 * @param sessionId - source Session id.
 * @returns the stored metadata plus the rendered Markdown.
 */
async function createHandoff(ctx, sessionId) {
  const query = ctx.get('sessionQuery')
  if (query === undefined) {
    return { ok: false, error: { code: 'session-query-unavailable', message: '缺少 sessionQuery 服务，无法读取会话记录' } }
  }
  let snapshot
  try {
    snapshot = await query.readSession(sessionId)
  } catch (error) {
    return { ok: false, error: { code: 'session-read-failed', message: `读取会话记录失败：${messageOf(error)}` } }
  }
  const events = Array.isArray(snapshot?.events) ? snapshot.events : []
  const header = snapshot?.session ?? {}
  const title = latestTitle(events)
  const createdAt = new Date().toISOString()
  const markdown = buildHandoffDocument({
    title,
    sessionId,
    cwd: typeof header.cwd === 'string' ? header.cwd : '',
    exportedAt: createdAt,
    events,
  })
  const id = newHandoffId()
  const displayTitle = title === '' ? '未命名会话' : title
  const item = await saveHandoff({
    markdown,
    meta: {
      id,
      title: displayTitle,
      createdAt,
      sessionId,
      workspaceId: resolveWorkspaceId(ctx, sessionId),
      cwd: typeof header.cwd === 'string' ? header.cwd : '',
      fileName: handoffFileName(displayTitle, id),
    },
  })
  return { ok: true, item, markdown }
}

async function readJsonBody(request) {
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return { ok: false, error: { code: 'too-large', message: '请求体过大' } }
  }
  let text
  try {
    text = await request.text()
  } catch (error) {
    return { ok: false, error: { code: 'unreadable-body', message: messageOf(error) } }
  }
  if (text.length > MAX_BODY_BYTES) return { ok: false, error: { code: 'too-large', message: '请求体过大' } }
  try {
    const parsed = JSON.parse(text === '' ? '{}' : text)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: { code: 'bad-request', message: '请求体必须是 JSON 对象' } }
    }
    return { ok: true, value: parsed }
  } catch {
    return { ok: false, error: { code: 'bad-request', message: '请求体不是合法 JSON' } }
  }
}

async function handleGet() {
  const items = await listHandoffs()
  return json({
    ok: true,
    directory: await handoffDirectory(),
    defaultDirectory: defaultHandoffDirectory(),
    items,
  })
}

async function handlePost(ctx, request) {
  const body = await readJsonBody(request)
  if (body.ok === false) return json(body, 400)
  const payload = body.value
  const action = typeof payload.action === 'string' ? payload.action : ''

  if (action === 'export') {
    const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : ''
    if (sessionId === '') return failure('bad-request', '缺少 sessionId', 400)
    return json(await createHandoff(ctx, sessionId))
  }

  if (action === 'read') {
    const stored = await readHandoff(typeof payload.id === 'string' ? payload.id : '')
    if (stored === undefined) return failure('not-found', '这条历史会话不存在或已被删除')
    return json({ ok: true, item: stored.item, markdown: stored.markdown })
  }

  if (action === 'delete') {
    const removed = await deleteHandoff(typeof payload.id === 'string' ? payload.id : '')
    if (!removed) return failure('not-found', '这条历史会话不存在或已被删除')
    return json({ ok: true, removed: true })
  }

  if (action === 'settings') {
    return json({
      ok: true,
      directory: await handoffDirectory(),
      defaultDirectory: defaultHandoffDirectory(),
    })
  }

  if (action === 'save-settings') {
    const directory = typeof payload.directory === 'string' ? payload.directory.trim() : ''
    if (!isAbsoluteDirectory(directory)) {
      return failure('invalid-directory', `请填写绝对路径，例如 ${defaultHandoffDirectory()}`, 400)
    }
    try {
      const saved = await saveHandoffDirectory(directory)
      return json({ ok: true, directory: saved })
    } catch (error) {
      return failure('settings-failed', `无法使用该目录：${messageOf(error)}`)
    }
  }

  return failure('bad-request', `未知操作：${action === '' ? '（空）' : action}`, 400)
}

/**
 * Answer one request of the handoff route. Exported so the Host half can be
 * exercised without a live browser peer.
 * @param ctx - Host context.
 * @param request - Fetch request.
 * @returns the JSON response.
 */
export async function handleRequest(ctx, request) {
  try {
    if (request.method === 'GET') return await handleGet()
    return await handlePost(ctx, request)
  } catch (error) {
    return failure('internal', messageOf(error), 500)
  }
}
