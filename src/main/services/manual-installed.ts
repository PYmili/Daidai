import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { findSoftwareItem } from '@shared/catalog'
import {
  EMPTY_MANUAL_INSTALLED_STORE,
  parseManualInstalledStore,
  serializeManualInstalledStore,
  withManualInstalled,
  type ManualInstalledStore
} from '@shared/manual-installed'

/** E2E 用 `DAIDAI_E2E_MANUAL_INSTALLED_FILE` 重定向，避免读写宿主机用户数据。 */
export function manualInstalledFilePath(userDataPath: string): string {
  const override = process.env.DAIDAI_E2E_MANUAL_INSTALLED_FILE?.trim() ?? ''
  return override === '' ? join(userDataPath, 'manual-installed.json') : override
}

/** 读取时丢弃目录中已不存在的 itemId，保证存储与软件目录一致。 */
export async function readManualInstalledStore(
  userDataPath: string
): Promise<ManualInstalledStore> {
  let raw: string

  try {
    raw = await readFile(manualInstalledFilePath(userDataPath), 'utf8')
  } catch {
    return EMPTY_MANUAL_INSTALLED_STORE
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    // 损坏文件先备份再继续，避免下次写入静默覆盖用户数据。
    await rename(
      manualInstalledFilePath(userDataPath),
      `${manualInstalledFilePath(userDataPath)}.corrupt-${String(Date.now())}`
    ).catch(() => {})
    return EMPTY_MANUAL_INSTALLED_STORE
  }

  const store = parseManualInstalledStore(parsed)

  return {
    version: store.version,
    itemIds: store.itemIds.filter((itemId) => findSoftwareItem(itemId) !== undefined)
  }
}

async function writeManualInstalledStore(
  userDataPath: string,
  store: ManualInstalledStore
): Promise<void> {
  const file = manualInstalledFilePath(userDataPath)
  await mkdir(dirname(file), { recursive: true })
  const tempPath = `${file}.${String(process.pid)}.${String(Date.now())}.tmp`
  await writeFile(tempPath, serializeManualInstalledStore(store), 'utf8')
  await rename(tempPath, file)
}

export async function listManualInstalled(userDataPath: string): Promise<string[]> {
  const store = await readManualInstalledStore(userDataPath)
  return [...store.itemIds]
}

/** 未知 itemId 直接报错，避免渲染器伪造目录外条目。 */
export async function setManualInstalled(
  userDataPath: string,
  itemId: string,
  installed: boolean
): Promise<string[]> {
  const normalized = itemId.trim()

  if (normalized === '' || findSoftwareItem(normalized) === undefined) {
    throw new Error(`未知的软件目录项：${itemId}`)
  }

  const store = await readManualInstalledStore(userDataPath)
  const next = withManualInstalled(store, normalized, installed)
  await writeManualInstalledStore(userDataPath, next)

  return [...next.itemIds]
}
