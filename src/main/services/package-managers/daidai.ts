import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  daidaiInstalledPackages,
  parseDaidaiInstalledStore as parseDaidaiInstalledStoreRecords
} from '@shared/daidai-installed'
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

/**
 * 保留旧导出名供检测/测试使用；实际解析与字段兼容统一走共享解析器。
 */
export function parseDaidaiInstalledStore(raw: string): InstalledPackage[] {
  return daidaiInstalledPackages(parseDaidaiInstalledStoreRecords(raw))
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
