export const RUN_KINDS = [
  'scan',
  'bootstrap',
  'install',
  'uninstall',
  'upgrade',
  'mirror',
  'env',
  'preset'
] as const

export type RunKind = (typeof RUN_KINDS)[number]

export const RUN_STATUSES = ['success', 'failed', 'cancelled'] as const

export type RunStatus = (typeof RUN_STATUSES)[number]

export interface RunLogEntry {
  readonly id: string
  readonly at: string
  readonly kind: RunKind
  readonly title: string
  readonly status: RunStatus
  readonly detail: string
  readonly output?: string
  readonly jobId?: string
}

export interface RunLogQuery {
  readonly kind?: RunKind | 'all'
  readonly status?: RunStatus | 'all'
  readonly query?: string
  readonly limit?: number
}

export const RUN_KIND_LABELS: Record<RunKind, string> = {
  scan: '检测',
  bootstrap: '底座安装',
  install: '安装',
  uninstall: '卸载',
  upgrade: '升级',
  mirror: '镜像源',
  env: '环境变量',
  preset: '配置方案'
}

export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  success: '成功',
  failed: '失败',
  cancelled: '已取消'
}

export function isRunKind(value: unknown): value is RunKind {
  return typeof value === 'string' && (RUN_KINDS as readonly string[]).includes(value)
}

export function isRunStatus(value: unknown): value is RunStatus {
  return typeof value === 'string' && (RUN_STATUSES as readonly string[]).includes(value)
}

export function normalizeRunLogQuery(input: unknown): RunLogQuery {
  if (typeof input !== 'object' || input === null) {
    return {}
  }

  const record = input as Record<string, unknown>
  const kind = isRunKind(record.kind) || record.kind === 'all' ? record.kind : undefined
  const status = isRunStatus(record.status) || record.status === 'all' ? record.status : undefined
  const query = typeof record.query === 'string' ? record.query.trim() : undefined
  const limit =
    typeof record.limit === 'number' && Number.isFinite(record.limit)
      ? Math.min(Math.max(Math.trunc(record.limit), 1), 500)
      : undefined

  return { kind, status, query, limit }
}

export function filterRunLogs(
  entries: readonly RunLogEntry[],
  query: RunLogQuery
): readonly RunLogEntry[] {
  const normalizedQuery = query.query?.toLocaleLowerCase('zh-CN') ?? ''

  return entries.filter((entry) => {
    if (query.kind !== undefined && query.kind !== 'all' && entry.kind !== query.kind) {
      return false
    }

    if (query.status !== undefined && query.status !== 'all' && entry.status !== query.status) {
      return false
    }

    if (normalizedQuery === '') {
      return true
    }

    const haystack = `${entry.title} ${entry.detail} ${entry.output ?? ''}`.toLocaleLowerCase(
      'zh-CN'
    )
    return haystack.includes(normalizedQuery)
  })
}

export function parseRunLogLines(raw: string): RunLogEntry[] {
  const entries: RunLogEntry[] = []

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === '') {
      continue
    }

    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (isRunLogEntry(parsed)) {
        entries.push(parsed)
      }
    } catch {
      // 跳过损坏行，保留其余记录。
    }
  }

  return entries
}

export function isRunLogEntry(value: unknown): value is RunLogEntry {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const record = value as Record<string, unknown>

  return (
    typeof record.id === 'string' &&
    record.id !== '' &&
    typeof record.at === 'string' &&
    record.at !== '' &&
    isRunKind(record.kind) &&
    typeof record.title === 'string' &&
    record.title !== '' &&
    isRunStatus(record.status) &&
    typeof record.detail === 'string' &&
    (record.output === undefined || typeof record.output === 'string') &&
    (record.jobId === undefined || typeof record.jobId === 'string')
  )
}
