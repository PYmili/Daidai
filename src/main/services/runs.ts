import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  filterRunLogs,
  normalizeRunLogQuery,
  parseRunLogLines,
  type RunLogEntry,
  type RunLogQuery
} from '@shared/runs'

const LOG_DIRECTORY = 'logs'
const LOG_FILE = 'runs.jsonl'
const MAX_LOG_BYTES = 2 * 1024 * 1024
const KEEP_LINES = 500
const MAX_OUTPUT_CHARS = 8 * 1024
const DEFAULT_LIMIT = 200

export type RunLogInput = Omit<RunLogEntry, 'id' | 'at'> & { readonly at?: string }

export function getRunLogPath(userDataPath: string): string {
  return join(userDataPath, LOG_DIRECTORY, LOG_FILE)
}

function truncateOutput(output: string | undefined): string | undefined {
  if (output === undefined) {
    return undefined
  }

  return output.length > MAX_OUTPUT_CHARS
    ? `${output.slice(0, MAX_OUTPUT_CHARS)}\n…（输出已截断）`
    : output
}

export async function appendRunLog(userDataPath: string, input: RunLogInput): Promise<RunLogEntry> {
  const file = getRunLogPath(userDataPath)
  await mkdir(join(userDataPath, LOG_DIRECTORY), { recursive: true })

  const entry: RunLogEntry = {
    id: randomUUID(),
    at: input.at ?? new Date().toISOString(),
    kind: input.kind,
    title: input.title,
    status: input.status,
    detail: input.detail,
    output: truncateOutput(input.output),
    jobId: input.jobId
  }

  try {
    const info = await stat(file)
    if (info.size > MAX_LOG_BYTES) {
      const existing = parseRunLogLines(await readFile(file, 'utf8'))
      const kept = existing.slice(-KEEP_LINES)
      await writeFile(file, kept.map((value) => JSON.stringify(value)).join('\n') + '\n', 'utf8')
    }
  } catch {
    // 文件不存在或无法 stat 时直接追加。
  }

  await appendFile(file, `${JSON.stringify(entry)}\n`, 'utf8')

  return entry
}

export async function listRunLogs(userDataPath: string, rawQuery: unknown): Promise<RunLogEntry[]> {
  const query: RunLogQuery = normalizeRunLogQuery(rawQuery)
  const file = getRunLogPath(userDataPath)

  let raw: string
  try {
    raw = await readFile(file, 'utf8')
  } catch {
    return []
  }

  const entries = parseRunLogLines(raw).sort((a, b) => b.at.localeCompare(a.at))
  const filtered = filterRunLogs(entries, query)

  return filtered.slice(0, query.limit ?? DEFAULT_LIMIT)
}

export async function clearRunLogs(userDataPath: string): Promise<void> {
  await rm(getRunLogPath(userDataPath), { force: true })
}
