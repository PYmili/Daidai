import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
  parseDaidaiInstalledStore,
  serializeDaidaiInstalledStore,
  type DaidaiInstalledRecord,
  type DaidaiVersionRecord
} from '@shared/daidai-installed'
import type { DaidaiScope, DaidaiStrategy } from '@shared/daidai-manifest'

export const DAIDAI_INSTALLED_STORE_FILE = 'installed.json'
const MAX_HISTORY_ENTRIES = 20

export interface DaidaiRecordInput {
  readonly id: string
  readonly version: string
  readonly name: string | null
  readonly strategy: DaidaiStrategy | null
  readonly scope: DaidaiScope | null
  readonly installPath: string | null
  readonly installedAt?: string
  readonly sha256: string | null
}

const writeQueues = new Map<string, Promise<unknown>>()

export function installedStoreFilePath(storePath: string): string {
  return join(storePath, DAIDAI_INSTALLED_STORE_FILE)
}

/** 串行化同一路径的读改写，避免两个安装任务同时写坏 installed.json。 */
function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = writeQueues.get(key) ?? Promise.resolve()
  const next = previous.then(task, task)
  writeQueues.set(
    key,
    next.then(
      () => undefined,
      () => undefined
    )
  )
  return next
}

export async function readRecords(storePath: string): Promise<DaidaiInstalledRecord[]> {
  let raw: string

  try {
    raw = await readFile(installedStoreFilePath(storePath), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }

    throw error
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('installed.json 不是合法 JSON；请备份后删除该文件再试。')
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !Array.isArray((parsed as { packages?: unknown }).packages)
  ) {
    throw new Error('installed.json 的格式无效；请备份后删除该文件再试。')
  }

  return [...parseDaidaiInstalledStore(raw)]
}

async function writeRecords(
  storePath: string,
  records: readonly DaidaiInstalledRecord[]
): Promise<void> {
  await mkdir(storePath, { recursive: true })
  const file = installedStoreFilePath(storePath)
  const tempFile = `${file}.${String(process.pid)}.${String(Date.now())}.tmp`

  await writeFile(
    tempFile,
    `${JSON.stringify(serializeDaidaiInstalledStore(records), null, 2)}\n`,
    'utf8'
  )
  await rename(tempFile, file)
}

function historyFor(
  existing: DaidaiInstalledRecord | undefined,
  installedAt: string
): DaidaiVersionRecord[] {
  const history = [...(existing?.history ?? [])]

  if (existing !== undefined && existing.version !== '') {
    history.push({ version: existing.version, installedAt: existing.installedAt ?? installedAt })
  }

  return history.slice(-MAX_HISTORY_ENTRIES)
}

export function upsertRecord(
  storePath: string,
  input: DaidaiRecordInput
): Promise<DaidaiInstalledRecord> {
  const key = resolve(installedStoreFilePath(storePath))

  return enqueue(key, async () => {
    const records = await readRecords(storePath)
    const existingIndex = records.findIndex((record) => record.id === input.id)
    const existing = existingIndex >= 0 ? records[existingIndex] : undefined
    const installedAt = input.installedAt ?? new Date().toISOString()
    const record: DaidaiInstalledRecord = {
      id: input.id,
      version: input.version,
      name: input.name,
      strategy: input.strategy,
      scope: input.scope,
      installPath: input.installPath,
      installedAt,
      sha256: input.sha256,
      history:
        existing !== undefined && existing.version !== input.version
          ? historyFor(existing, installedAt)
          : [...(existing?.history ?? [])]
    }

    const next =
      existingIndex >= 0
        ? records.map((entry, index) => (index === existingIndex ? record : entry))
        : [...records, record]

    await writeRecords(storePath, next)
    return record
  })
}

export function removeRecord(storePath: string, id: string): Promise<boolean> {
  const key = resolve(installedStoreFilePath(storePath))

  return enqueue(key, async () => {
    const records = await readRecords(storePath)
    const next = records.filter((record) => record.id !== id)

    if (next.length === records.length) {
      return false
    }

    await writeRecords(storePath, next)
    return true
  })
}
