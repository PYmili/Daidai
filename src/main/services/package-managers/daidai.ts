import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  InstalledPackage,
  ProviderInstalledPackages,
  ProviderStatus
} from '@shared/package-managers'
import { toErrorMessage } from './command'

const INSTALLED_STORE_FILE = 'installed.json'

export function getDaidaiStorePath(userDataPath: string): string {
  return join(userDataPath, 'packages')
}

export function detectDaidai(version: string, storePath: string): ProviderStatus {
  return {
    id: 'daidai',
    mode: 'builtin',
    installed: true,
    version,
    executablePath: storePath,
    error: null,
    checkedAt: new Date().toISOString()
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function parseDaidaiInstalledStore(raw: string): InstalledPackage[] {
  const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))

  if (!isRecord(parsed) || !Array.isArray(parsed.packages)) {
    return []
  }

  const packages: InstalledPackage[] = []

  for (const entry of parsed.packages) {
    if (!isRecord(entry)) {
      continue
    }

    const id = entry.id
    const version = entry.version

    if (typeof id === 'string' && id.length > 0) {
      packages.push({
        provider: 'daidai',
        id,
        version: typeof version === 'string' ? version : null
      })
    }
  }

  return packages
}

export function listInstalledDaidai(storePath: string): ProviderInstalledPackages {
  const file = join(storePath, INSTALLED_STORE_FILE)

  if (!existsSync(file)) {
    return { provider: 'daidai', packages: [], error: null }
  }

  try {
    return {
      provider: 'daidai',
      packages: parseDaidaiInstalledStore(readFileSync(file, 'utf8')),
      error: null
    }
  } catch (error) {
    return {
      provider: 'daidai',
      packages: [],
      error: toErrorMessage(error)
    }
  }
}
