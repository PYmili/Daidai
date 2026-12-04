export const MANUAL_INSTALLED_VERSION = 1

/**
 * 手动标记的便携版/绿色版软件。
 * 只记录软件目录 itemId，不写入包管理器归属。
 */
export interface ManualInstalledStore {
  readonly version: typeof MANUAL_INSTALLED_VERSION
  readonly itemIds: readonly string[]
}

export interface ManualInstalledSetRequest {
  readonly itemId: string
  readonly installed: boolean
}

export const EMPTY_MANUAL_INSTALLED_STORE: ManualInstalledStore = {
  version: MANUAL_INSTALLED_VERSION,
  itemIds: []
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function normalizeItemIds(values: readonly unknown[]): string[] {
  const seen = new Set<string>()
  const itemIds: string[] = []

  for (const value of values) {
    if (typeof value !== 'string') {
      continue
    }

    const itemId = value.trim()
    if (itemId !== '' && !seen.has(itemId)) {
      seen.add(itemId)
      itemIds.push(itemId)
    }
  }

  return itemIds
}

/** 未知字段容错：只要求 version 与 itemIds 合法。 */
export function isManualInstalledStore(value: unknown): value is ManualInstalledStore {
  if (!isRecord(value) || value.version !== MANUAL_INSTALLED_VERSION) {
    return false
  }

  return Array.isArray(value.itemIds) && value.itemIds.every((itemId) => typeof itemId === 'string')
}

/** 解析失败一律回退为空清单；单条非法值只丢弃该条，避免损坏文件阻断扫描。 */
export function parseManualInstalledStore(value: unknown): ManualInstalledStore {
  if (
    !isRecord(value) ||
    value.version !== MANUAL_INSTALLED_VERSION ||
    !Array.isArray(value.itemIds)
  ) {
    return EMPTY_MANUAL_INSTALLED_STORE
  }

  return {
    version: MANUAL_INSTALLED_VERSION,
    itemIds: normalizeItemIds(value.itemIds)
  }
}

export function serializeManualInstalledStore(store: ManualInstalledStore): string {
  return `${JSON.stringify(
    { version: MANUAL_INSTALLED_VERSION, itemIds: normalizeItemIds(store.itemIds) },
    null,
    2
  )}\n`
}

/** 重复标记/取消保持幂等；只接受已 trim 的非空 itemId。 */
export function withManualInstalled(
  store: ManualInstalledStore,
  itemId: string,
  installed: boolean
): ManualInstalledStore {
  const normalized = itemId.trim()
  if (normalized === '') {
    return store
  }

  const itemIds = new Set(normalizeItemIds(store.itemIds))

  if (installed) {
    itemIds.add(normalized)
  } else {
    itemIds.delete(normalized)
  }

  return { version: MANUAL_INSTALLED_VERSION, itemIds: [...itemIds] }
}

export function parseManualInstalledSetRequest(value: unknown): ManualInstalledSetRequest | null {
  if (!isRecord(value)) {
    return null
  }

  const { itemId, installed } = value

  if (typeof itemId !== 'string' || itemId.trim() === '' || typeof installed !== 'boolean') {
    return null
  }

  return { itemId: itemId.trim(), installed }
}
