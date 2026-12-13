/**
 * Pure conversion from a Session's committed events to one self-contained
 * handoff document. No IO and no Cordis dependency: the Host route owns
 * reading, storing, and serving the result.
 */

/** Per-message cap so one huge dump cannot dominate the handoff. */
const MAX_MESSAGE_CHARS = 12000

/** Whole-document cap; later transcript turns are folded once this is reached. */
const MAX_DOCUMENT_CHARS = 400000

/** Tool names whose arguments usually name the files a turn touched. */
const FILE_TOOLS = /^(write|edit|apply_patch|read|create|str_replace|multi_edit)/iu

/** Title used when a Session has no stored title. */
const UNTITLED = '未命名会话'

/**
 * Read the latest durable Session title from a log snapshot.
 * @param events - committed logical events in seq order.
 * @returns the trimmed title, or an empty string when none is stored.
 */
export function latestTitle(events) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type !== 'session/title') continue
    const title = event.data?.title
    if (typeof title === 'string' && title.trim() !== '') return title.trim()
  }
  return ''
}

/**
 * Render the visible text of one message content array, keeping attachments as
 * short labels so the receiver knows they existed.
 * @param blocks - message content blocks.
 * @returns the visible text joined by blank lines.
 */
function visibleText(blocks) {
  if (!Array.isArray(blocks)) return ''
  const parts = []
  for (const block of blocks) {
    if (block?.type === 'text' && typeof block.text === 'string' && block.text !== '') {
      parts.push(block.text)
    } else if (block?.type === 'image') {
      parts.push(`[图片附件：${labelOf(block.attachment, 'image')}]`)
    } else if (block?.type === 'file') {
      parts.push(`[文件附件：${labelOf(block.attachment, 'file')}]`)
    }
  }
  return parts.join('\n\n')
}

function labelOf(attachment, fallback) {
  const name = typeof attachment?.name === 'string' ? attachment.name.trim() : ''
  return name === '' ? fallback : name
}

/**
 * Group committed events into conversation turns.
 * @param events - committed logical events in seq order.
 * @returns turns with user text, assistant text, and tool names, oldest first.
 */
export function collectTurns(events) {
  const turns = []
  let current
  const begin = () => {
    current = { user: [], assistant: [], tools: [] }
    turns.push(current)
    return current
  }
  const active = () => current ?? begin()
  for (const event of events) {
    switch (event?.type) {
      case 'turn/start':
        begin()
        break
      case 'turn/end':
        current = undefined
        break
      case 'user/message': {
        if (event.surfaceOp !== 'append') break
        if (event.data?.source?.kind !== 'user') break
        const text = visibleText(event.data?.content).trim()
        if (text !== '') active().user.push(text)
        break
      }
      case 'assistant/message': {
        if (event.surfaceOp !== 'append') break
        const text = visibleText(event.data?.message?.content).trim()
        if (text !== '') active().assistant.push(text)
        break
      }
      case 'tool/call': {
        const name = event.data?.name
        if (typeof name === 'string' && name !== '') active().tools.push({ name, arguments: event.data?.arguments })
        break
      }
      default:
        break
    }
  }
  return turns.filter(turn => turn.user.length > 0 || turn.assistant.length > 0 || turn.tools.length > 0)
}

/**
 * Extract the file paths a turn's tool calls name.
 * @param tools - tool calls collected for one turn.
 * @returns distinct path strings in call order.
 */
export function touchedFiles(tools) {
  const seen = new Set()
  for (const tool of tools) {
    if (!FILE_TOOLS.test(tool.name)) continue
    if (typeof tool.arguments !== 'string') continue
    let parsed
    try {
      parsed = JSON.parse(tool.arguments)
    } catch {
      continue
    }
    for (const key of ['file_path', 'filePath', 'path', 'notebook_path']) {
      const value = parsed?.[key]
      if (typeof value !== 'string' || value.trim() === '') continue
      seen.add(value.trim())
    }
  }
  return [...seen]
}

/** Keep a message readable inside one section. */
function capped(text) {
  if (text.length <= MAX_MESSAGE_CHARS) return text
  return `${text.slice(0, MAX_MESSAGE_CHARS)}\n\n…（超出 ${String(text.length - MAX_MESSAGE_CHARS)} 个字符，已截断）`
}

/** Markdown blockquote for one user message. */
function quoted(text) {
  return text
    .replace(/\r\n?/gu, '\n')
    .replace(/\n+$/u, '')
    .split('\n')
    .map(line => (line === '' ? '>' : `> ${line}`))
    .join('\n')
}

/**
 * Build the handoff document for one Session snapshot.
 * @param input - Session identity, location, export time, and its committed events.
 * @returns Markdown ending in exactly one newline.
 */
export function buildHandoffDocument(input) {
  const events = Array.isArray(input.events) ? input.events : []
  const title = (input.title ?? '').trim() === '' ? latestTitle(events) || UNTITLED : input.title.trim()
  const turns = collectTurns(events)
  const files = [...new Set(turns.flatMap(turn => touchedFiles(turn.tools)))].slice(0, 60)
  const exportedAt = input.exportedAt ?? new Date().toISOString()
  const firstUser = turns.find(turn => turn.user.length > 0)?.user[0] ?? ''
  const lastTurn = turns[turns.length - 1]
  const lastUser = lastTurn?.user[lastTurn.user.length - 1] ?? ''
  const lastAssistant = lastTurn?.assistant[lastTurn.assistant.length - 1] ?? ''

  const lines = [
    `# 会话交接：${title}`,
    '',
    '> **接手这份文档的助手请先读这里。** 这是上一个会话导出的交接文档，包含任务背景、已完成的进展、涉及的文件和下一步。'
      + '请通读后直接按「下一步」继续工作，不需要再让用户复述背景；若文档与当前仓库或文件不一致，先核对事实再继续。',
    '',
    '| 项目 | 值 |',
    '| --- | --- |',
    `| 来源会话 | \`${input.sessionId ?? ''}\` |`,
    `| 工作目录 | ${input.cwd ? `\`${input.cwd}\`` : '（未记录）'} |`,
    `| 导出时间 | ${exportedAt} |`,
    `| 轮次 | ${String(turns.length)} |`,
    '',
    '## 任务目标',
    '',
    firstUser === '' ? '（会话中没有记录用户消息）' : capped(firstUser),
    '',
    '## 关键进展',
    '',
  ]

  if (turns.length === 0) {
    lines.push('（会话中没有可导出的对话）')
  } else {
    turns.forEach((turn, index) => {
      const user = turn.user[turn.user.length - 1] ?? ''
      const answer = turn.assistant[turn.assistant.length - 1] ?? ''
      lines.push(`### 第 ${String(index + 1)} 轮`)
      lines.push('')
      if (user !== '') {
        lines.push('**用户请求**')
        lines.push('')
        lines.push(capped(user))
        lines.push('')
      }
      lines.push('**本轮结论**')
      lines.push('')
      lines.push(answer === '' ? '（本轮没有产生文字结论）' : capped(answer))
      lines.push('')
    })
  }

  lines.push('## 涉及文件', '')
  if (files.length === 0) lines.push('（未记录文件操作）')
  else for (const file of files) lines.push(`- \`${file}\``)
  lines.push('')

  lines.push('## 最近进展', '')
  if (lastAssistant === '') lines.push('（最后一轮没有文字结论）')
  else lines.push(capped(lastAssistant))
  lines.push('')

  lines.push('## 下一步', '')
  if (lastUser === '') lines.push('- 依据上面的目标与结论继续；完成后向用户确认结果。')
  else {
    lines.push('承接最后一轮用户请求继续：')
    lines.push('')
    lines.push(quoted(capped(lastUser)))
  }
  lines.push('')

  lines.push('## 完整对话记录', '')
  let budget = MAX_DOCUMENT_CHARS
  let omitted = false
  const transcript = []
  turns.forEach((turn, index) => {
    if (budget <= 0) {
      if (!omitted) {
        transcript.push(`_（第 ${String(index + 1)} 轮及之后的内容因文档长度上限省略）_`)
        omitted = true
      }
      return
    }
    const block = []
    block.push(`### 第 ${String(index + 1)} 轮`)
    block.push('')
    for (const user of turn.user) {
      block.push('**用户**')
      block.push('')
      block.push(quoted(capped(user)))
      block.push('')
    }
    for (const answer of turn.assistant) {
      block.push('**助手**')
      block.push('')
      block.push(capped(answer))
      block.push('')
    }
    if (turn.tools.length > 0) {
      block.push(`**工具调用（${String(turn.tools.length)} 次）**`)
      block.push('')
      for (const tool of turn.tools.slice(0, 40)) block.push(`- \`${tool.name}\``)
      block.push('')
    }
    const rendered = block.join('\n')
    budget -= rendered.length
    transcript.push(rendered)
  })
  lines.push(transcript.join('\n'))

  return `${lines.join('\n').trimEnd()}\n`
}

/**
 * Render the first user message of a Session as a short list-row title hint.
 * @param events - committed logical events in seq order.
 * @returns one normalized line, or an empty string.
 */
export function firstUserLine(events) {
  const turn = collectTurns(events).find(candidate => candidate.user.length > 0)
  const text = turn?.user[0] ?? ''
  return text.replace(/\s+/gu, ' ').trim().slice(0, 120)
}

/**
 * Render the next-step prompt that the receiving Session submits with the
 * handoff file attached.
 * @param item - stored handoff metadata and its on-disk location.
 * @returns one instruction paragraph.
 */
export function buildContinuePrompt(item) {
  const name = item?.fileName ?? 'handoff.md'
  const location = typeof item?.path === 'string' && item.path !== '' ? `文件位置：${item.path}\n\n` : ''
  return [
    `这是上一个会话的交接文档（${name}），已作为附件提供。`,
    location
      + '请先通读附件里的交接内容，然后直接按文档中的「下一步」继续工作，不需要再向用户确认背景。',
    '如果文档描述与当前工作目录的实际情况不一致，请先核对再继续，并在回复里说明差异。',
  ].join('\n\n')
}
