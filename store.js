/**
 * Durable storage for exported handoff documents: one Markdown file plus one
 * JSON metadata file per export, inside one configured folder.
 *
 * The folder defaults to `dsh-history` beside the harness workspace and can be
 * changed from the history dialog; the choice is persisted under
 * `<DSH_HOME>/session-handoff/settings.json`.
 */

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import os from 'node:os'

/** Accepted stored id shape; also the path-traversal guard. */
const ID_PATTERN = /^[0-9a-z][0-9a-z-]{0,63}$/

/** Most exports one listing returns. */
const LIST_LIMIT = 200

/** Folder used until the user picks another one. */
const FIXED_DIRECTORY = path.join(homeDirectory(), 'dsh-history')

/** Absolute-path form accepted from the settings dialog. */
const ABSOLUTE_PATH = /^(?:[A-Za-z]:[\\/]|\\\\|\/)/u

/** Resolved folder, cached after the first read; `null` until loaded. */
let cachedDirectory = null

/**
 * Resolve the harness home without touching the filesystem.
 * @returns an absolute directory path.
 */
function homeDirectory() {
  const configured = process.env.DSH_HOME
  if (typeof configured === 'string' && configured.trim() !== '') return configured.trim()
  return path.join(os.homedir(), '.dsh')
}

/**
 * Path of the persisted settings record.
 * @returns an absolute file path.
 */
function settingsFile() {
  return path.join(homeDirectory(), 'session-handoff', 'settings.json')
}

/**
 * Whether a value is an absolute folder path this store can use.
 * @param value - candidate path.
 * @returns true for an absolute path.
 */
export function isAbsoluteDirectory(value) {
  return typeof value === 'string' && value.trim() !== '' && ABSOLUTE_PATH.test(value.trim())
}

/**
 * The folder used when no setting is stored.
 * @returns the fixed default path.
 */
export function defaultHandoffDirectory() {
  return FIXED_DIRECTORY
}

/**
 * Resolve the directory holding exported handoffs.
 * @returns an absolute directory path; nothing is created here.
 */
export async function handoffDirectory() {
  const override = process.env.DSH_HANDOFF_DIR
  if (typeof override === 'string' && override.trim() !== '') return path.resolve(override.trim())
  if (cachedDirectory !== null) return cachedDirectory
  try {
    const parsed = JSON.parse(await readFile(settingsFile(), 'utf8'))
    if (isAbsoluteDirectory(parsed?.directory)) {
      cachedDirectory = path.resolve(parsed.directory.trim())
      return cachedDirectory
    }
  } catch {
    /* no saved choice yet */
  }
  cachedDirectory = FIXED_DIRECTORY
  return cachedDirectory
}

/**
 * Persist a new export folder and use it immediately.
 * @param directory - absolute folder path.
 * @returns the resolved folder.
 */
export async function saveHandoffDirectory(directory) {
  if (!isAbsoluteDirectory(directory)) throw new Error('an absolute directory path is required')
  const target = path.resolve(directory.trim())
  await mkdir(target, { recursive: true })
  const file = settingsFile()
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify({ directory: target }, null, 2), 'utf8')
  cachedDirectory = target
  return target
}

/**
 * Whether an id is one this store could have written.
 * @param id - candidate id.
 * @returns true for a safe stored id.
 */
export function isStoredId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id)
}

/**
 * Mint one new export id from the current time.
 * @returns a lowercase sortable id.
 */
export function newHandoffId() {
  const now = new Date()
  const stamp = [
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('')
  return `${stamp}-${randomBytes(3).toString('hex')}`
}

/**
 * Turn a Session title into a safe file leaf name.
 * @param title - stored Session title.
 * @param id - export id.
 * @returns a `.md` leaf name without path separators.
 */
export function handoffFileName(title, id) {
  const cleaned = (typeof title === 'string' ? title : '')
    .replace(/[\\/:*?"<>|\r\n\t]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, 60)
  const stem = cleaned === '' ? '会话交接' : cleaned
  return `${stem}-${id.slice(-6)}.md`
}

async function ensureDirectory() {
  const directory = await handoffDirectory()
  await mkdir(directory, { recursive: true })
  return directory
}

/**
 * Write one export.
 * @param input - metadata and the rendered Markdown.
 * @returns the stored metadata, including its absolute Markdown path.
 */
export async function saveHandoff(input) {
  const directory = await ensureDirectory()
  const meta = { ...input.meta, bytes: Buffer.byteLength(input.markdown, 'utf8') }
  const markdownPath = path.join(directory, `${meta.id}.md`)
  await writeFile(markdownPath, input.markdown, 'utf8')
  await writeFile(path.join(directory, `${meta.id}.json`), JSON.stringify(meta, null, 2), 'utf8')
  return { ...meta, path: markdownPath }
}

/**
 * List stored exports, newest first.
 * @returns stored metadata entries; unreadable records are skipped.
 */
export async function listHandoffs() {
  const directory = await handoffDirectory()
  let names
  try {
    names = await readdir(directory)
  } catch {
    return []
  }
  const items = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    const id = name.slice(0, -'.json'.length)
    if (!isStoredId(id)) continue
    try {
      const raw = await readFile(path.join(directory, name), 'utf8')
      const meta = JSON.parse(raw)
      if (meta === null || typeof meta !== 'object' || meta.id !== id) continue
      items.push({ ...meta, path: path.join(directory, `${id}.md`) })
    } catch {
      continue
    }
  }
  items.sort((left, right) => String(right.createdAt ?? '').localeCompare(String(left.createdAt ?? '')))
  return items.slice(0, LIST_LIMIT)
}

/**
 * Read one stored export.
 * @param id - stored export id.
 * @returns the metadata and Markdown, or undefined when absent.
 */
export async function readHandoff(id) {
  if (!isStoredId(id)) return undefined
  const directory = await handoffDirectory()
  try {
    const meta = JSON.parse(await readFile(path.join(directory, `${id}.json`), 'utf8'))
    const markdown = await readFile(path.join(directory, `${id}.md`), 'utf8')
    return { item: { ...meta, path: path.join(directory, `${id}.md`) }, markdown }
  } catch {
    return undefined
  }
}

/**
 * Delete one stored export and its metadata.
 * @param id - stored export id.
 * @returns true when an export was removed.
 */
export async function deleteHandoff(id) {
  if (!isStoredId(id)) return false
  const stored = await readHandoff(id)
  if (stored === undefined) return false
  const directory = await handoffDirectory()
  await rm(path.join(directory, `${id}.md`), { force: true })
  await rm(path.join(directory, `${id}.json`), { force: true })
  return true
}
