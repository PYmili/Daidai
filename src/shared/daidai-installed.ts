import type { InstalledPackage } from './package-managers'
import type { DaidaiScope, DaidaiStrategy } from './daidai-manifest'

export const DAIDAI_INSTALLED_STORE_VERSION = 1

export interface DaidaiVersionRecord {
  readonly version: string
  readonly installedAt: string
}

export interface DaidaiInstalledRecord {
  readonly id: string
  readonly version: string
  readonly name: string | null
  readonly strategy: DaidaiStrategy | null
  readonly scope: DaidaiScope | null
  readonly installPath: string | null
  readonly installedAt: string | null
  readonly sha256: string | null
  readonly history: readonly DaidaiVersionRecord[]
}

export interface DaidaiInstalledStore {
  readonly version: typeof DAIDAI_INSTALLED_STORE_VERSION
  readonly packages: readonly DaidaiInstalledRecord[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function strategyOrNull(value: unknown): DaidaiStrategy | null {
  return value === 'installer' || value === 'portable' ? value : null
}

function scopeOrNull(value: unknown): DaidaiScope | null {
  return value === 'user' || value === 'machine' ? value : null
}

function parseHistory(value: unknown): DaidaiVersionRecord[] {
  if (!Array.isArray(value)) {
    return []
  }

  const history: DaidaiVersionRecord[] = []

  for (const entry of value.slice(-20)) {
    if (!isRecord(entry)) {
      continue
    }

    const version = textOrNull(entry.version)
    const installedAt = textOrNull(entry.installedAt)

    if (version !== null && installedAt !== null) {
      history.push({ version, installedAt })
    }
  }

  return history
}

/**
 * 解析 `installed.json`。兼容最早只含 `{ packages: [{ id, version }] }` 的格式；
 * 旧记录的路径/策略为空，引擎不会把它们当作可卸载的托管安装。
 */
export function parseDaidaiInstalledStore(raw: string): DaidaiInstalledRecord[] {
  let parsed: unknown

  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    return []
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.packages)) {
    return []
  }

  const records: DaidaiInstalledRecord[] = []

  for (const entry of parsed.packages) {
    if (!isRecord(entry)) {
      continue
    }

    const id = textOrNull(entry.id)
    if (id === null) {
      continue
    }

    const version = textOrNull(entry.version) ?? ''
    records.push({
      id,
      version,
      name: textOrNull(entry.name),
      strategy: strategyOrNull(entry.strategy),
      scope: scopeOrNull(entry.scope),
      installPath: textOrNull(entry.installPath),
      installedAt: textOrNull(entry.installedAt),
      sha256: textOrNull(entry.sha256),
      history: parseHistory(entry.history)
    })
  }

  return records
}

export function daidaiInstalledPackages(
  records: readonly DaidaiInstalledRecord[]
): InstalledPackage[] {
  return records.map((record) => ({
    provider: 'daidai',
    id: record.id,
    version: record.version === '' ? null : record.version
  }))
}

export function serializeDaidaiInstalledStore(
  records: readonly DaidaiInstalledRecord[]
): DaidaiInstalledStore {
  return { version: DAIDAI_INSTALLED_STORE_VERSION, packages: [...records] }
}
