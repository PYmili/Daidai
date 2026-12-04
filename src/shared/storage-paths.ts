import type { Result } from './result'

export const STORAGE_PATH_KEYS = [
  'scoopRoot',
  'scoopGlobalRoot',
  'chocolateyRoot',
  'scoopCachePath',
  'chocolateyCachePath'
] as const

export type StoragePathKey = (typeof STORAGE_PATH_KEYS)[number]

/** 当前生效路径的来源；preference 表示 Daidai 持久化的用户偏好优先。 */
export type StoragePathSource = 'preference' | 'env' | 'config' | 'default'

export interface StoragePathDefinition {
  readonly key: StoragePathKey
  readonly label: string
  readonly description: string
  readonly provider: 'scoop' | 'chocolatey'
  readonly kind: 'root' | 'cache'
  readonly scope: 'user' | 'machine'
  readonly envVariable: string | null
  readonly requiresElevation: boolean
}

export const STORAGE_PATH_DEFINITIONS: readonly StoragePathDefinition[] = [
  {
    key: 'scoopRoot',
    label: 'Scoop 用户根目录',
    description: 'Scoop 本体与用户级软件位置；默认 %USERPROFILE%\\scoop。',
    provider: 'scoop',
    kind: 'root',
    scope: 'user',
    envVariable: 'SCOOP',
    requiresElevation: false
  },
  {
    key: 'scoopGlobalRoot',
    label: 'Scoop 全局根目录',
    description: '以 --global 安装的软件位置；默认 %ProgramData%\\scoop。',
    provider: 'scoop',
    kind: 'root',
    scope: 'machine',
    envVariable: 'SCOOP_GLOBAL',
    requiresElevation: false
  },
  {
    key: 'chocolateyRoot',
    label: 'Chocolatey 安装根目录',
    description: 'Chocolatey 本体、lib 与 bin 的位置；默认 %ProgramData%\\chocolatey。',
    provider: 'chocolatey',
    kind: 'root',
    scope: 'machine',
    envVariable: 'ChocolateyInstall',
    requiresElevation: true
  },
  {
    key: 'scoopCachePath',
    label: 'Scoop 缓存目录',
    description: '后续下载的安装包缓存；默认 <Scoop 根目录>\\cache。',
    provider: 'scoop',
    kind: 'cache',
    scope: 'user',
    envVariable: 'SCOOP_CACHE',
    requiresElevation: false
  },
  {
    key: 'chocolateyCachePath',
    label: 'Chocolatey 缓存目录',
    description:
      'Chocolatey 的包缓存；默认使用当前用户 %TEMP%，安装/升级时通过 --cache-location 传入。',
    provider: 'chocolatey',
    kind: 'cache',
    scope: 'machine',
    envVariable: null,
    requiresElevation: true
  }
] as const

export function storagePathDefinition(key: StoragePathKey): StoragePathDefinition {
  const definition = STORAGE_PATH_DEFINITIONS.find((entry) => entry.key === key)

  if (definition === undefined) {
    throw new Error(`未知的安装位置：${String(key)}`)
  }

  return definition
}

export interface StoragePathPreferences {
  readonly version: 1
  readonly scoopRoot: string | null
  readonly scoopGlobalRoot: string | null
  readonly chocolateyRoot: string | null
  readonly scoopCachePath: string | null
  readonly chocolateyCachePath: string | null
}

export const EMPTY_STORAGE_PATH_PREFERENCES: StoragePathPreferences = {
  version: 1,
  scoopRoot: null,
  scoopGlobalRoot: null,
  chocolateyRoot: null,
  scoopCachePath: null,
  chocolateyCachePath: null
}

/** 偏好文件的解析：缺字段/未知字段/非字符串一律按 null 处理。 */
export function parseStoragePathPreferences(raw: unknown): StoragePathPreferences {
  if (typeof raw !== 'object' || raw === null) {
    return EMPTY_STORAGE_PATH_PREFERENCES
  }

  const record = raw as Record<string, unknown>

  return {
    version: 1,
    scoopRoot: readPathValue(record.scoopRoot),
    scoopGlobalRoot: readPathValue(record.scoopGlobalRoot),
    chocolateyRoot: readPathValue(record.chocolateyRoot),
    scoopCachePath: readPathValue(record.scoopCachePath),
    chocolateyCachePath: readPathValue(record.chocolateyCachePath)
  }
}

export function serializeStoragePathPreferences(preferences: StoragePathPreferences): string {
  return `${JSON.stringify(preferences, null, 2)}\n`
}

function readPathValue(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/** IPC 更新：省略字段表示保持原值，null 表示恢复默认。 */
export interface StoragePathUpdate {
  readonly scoopRoot?: string | null
  readonly scoopGlobalRoot?: string | null
  readonly chocolateyRoot?: string | null
  readonly scoopCachePath?: string | null
  readonly chocolateyCachePath?: string | null
}

export type ParsedStoragePathUpdate =
  | { readonly ok: true; readonly update: StoragePathUpdate }
  | { readonly ok: false; readonly message: string }

export function parseStoragePathUpdate(raw: unknown): ParsedStoragePathUpdate {
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, message: '安装位置请求必须是对象。' }
  }

  const record = raw as Record<string, unknown>
  const update: {
    scoopRoot?: string | null
    scoopGlobalRoot?: string | null
    chocolateyRoot?: string | null
    scoopCachePath?: string | null
    chocolateyCachePath?: string | null
  } = {}

  for (const key of STORAGE_PATH_KEYS) {
    const value = record[key]

    if (value === undefined) {
      continue
    }

    if (value === null) {
      update[key] = null
      continue
    }

    if (typeof value !== 'string') {
      return { ok: false, message: `${storagePathDefinition(key).label} 必须是路径字符串或 null。` }
    }

    const trimmed = value.trim()
    update[key] = trimmed === '' ? null : trimmed
  }

  return { ok: true, update }
}

export function mergeStoragePathPreferences(
  current: StoragePathPreferences,
  update: StoragePathUpdate
): StoragePathPreferences {
  return {
    version: 1,
    scoopRoot: update.scoopRoot === undefined ? current.scoopRoot : update.scoopRoot,
    scoopGlobalRoot:
      update.scoopGlobalRoot === undefined ? current.scoopGlobalRoot : update.scoopGlobalRoot,
    chocolateyRoot:
      update.chocolateyRoot === undefined ? current.chocolateyRoot : update.chocolateyRoot,
    scoopCachePath:
      update.scoopCachePath === undefined ? current.scoopCachePath : update.scoopCachePath,
    chocolateyCachePath:
      update.chocolateyCachePath === undefined
        ? current.chocolateyCachePath
        : update.chocolateyCachePath
  }
}

export interface StoragePathDefaultEnvironment {
  readonly userProfile: string
  readonly programData: string
  readonly temp: string
}

export type StoragePathDefaults = Readonly<Record<StoragePathKey, string>>

function joinWindowsPath(base: string, child: string): string {
  const trimmed = base.trim().replace(/[\\/]+$/, '')
  return trimmed === '' ? child : `${trimmed}\\${child}`
}

/** 各字段的默认位置；纯函数，不读取真实环境。 */
export function defaultStoragePaths(
  environment: StoragePathDefaultEnvironment
): StoragePathDefaults {
  const scoopRoot = joinWindowsPath(environment.userProfile, 'scoop')

  return {
    scoopRoot,
    scoopGlobalRoot: joinWindowsPath(environment.programData, 'scoop'),
    chocolateyRoot: joinWindowsPath(environment.programData, 'chocolatey'),
    scoopCachePath: joinWindowsPath(scoopRoot, 'cache'),
    chocolateyCachePath: environment.temp
  }
}

export const STORAGE_PATH_MAX_LENGTH = 180

const DRIVE_PATH_PATTERN = /^([A-Za-z]):[\\/](.*)$/
const INVALID_SEGMENT_CHARACTERS = /[<>:"|?*]/
const RESERVED_SEGMENT_PATTERN = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0
    if (code < 0x20) {
      return true
    }
  }

  return false
}

export interface StoragePathValidationContext {
  readonly systemRoot: string
  readonly programFiles: string
  readonly programFilesX86: string
  readonly programData: string
  readonly userProfile: string
  /** 其他包管理器目录；目标不得与其相同或嵌套其中。 */
  readonly otherPaths: readonly string[]
}

function invalid(message: string): Result<string> {
  return { ok: false, error: { code: 'INVALID_STORAGE_PATH', message } }
}

/**
 * 校验绝对本地盘符路径。
 * 文件系统存在性/可写性由主进程在写入偏好前补充检查。
 */
export function validateStoragePath(
  input: string,
  context: StoragePathValidationContext
): Result<string> {
  const value = input.trim()

  if (value === '') {
    return invalid('路径不能为空。')
  }

  if (value.length > STORAGE_PATH_MAX_LENGTH) {
    return invalid(`路径不能超过 ${STORAGE_PATH_MAX_LENGTH} 个字符。`)
  }

  if (/^[\\/]{2}/.test(value)) {
    return invalid('不支持 UNC 或 \\\\?\\ 设备路径，请使用本地盘符路径。')
  }

  if (/^[\\/]/.test(value)) {
    return invalid('请输入带盘符的绝对路径，例如 D:\\Tools\\scoop。')
  }

  const match = DRIVE_PATH_PATTERN.exec(value)
  if (match === null) {
    return invalid('请输入带盘符的绝对路径，例如 D:\\Tools\\scoop。')
  }

  const rest = match[2] ?? ''
  const segments = rest.split(/[\\/]+/).filter((segment) => segment !== '')

  if (segments.length === 0) {
    return invalid('不能使用盘符根目录。')
  }

  for (const segment of segments) {
    if (segment === '.' || segment === '..') {
      return invalid('路径不能包含 . 或 .. 段。')
    }

    if (INVALID_SEGMENT_CHARACTERS.test(segment) || hasControlCharacter(segment)) {
      return invalid(`路径包含 Windows 不允许的字符：${segment}`)
    }

    if (/[. ]$/.test(segment)) {
      return invalid(`路径段不能以点或空格结尾：${segment}`)
    }

    if (RESERVED_SEGMENT_PATTERN.test(segment)) {
      return invalid(`路径不能使用 Windows 保留名：${segment}`)
    }
  }

  const systemRoots = [
    context.systemRoot,
    context.programFiles,
    context.programFilesX86,
    context.programData,
    context.userProfile
  ]

  for (const root of systemRoots) {
    if (root.trim() !== '' && isSameStoragePath(value, root)) {
      return invalid(`不能使用系统目录根：${root}`)
    }
  }

  for (const other of context.otherPaths) {
    if (other.trim() === '') {
      continue
    }

    if (isSameStoragePath(value, other)) {
      return invalid(`路径与另一个包管理器目录相同：${other}`)
    }

    if (isStoragePathNested(value, other)) {
      return invalid(`路径不能位于其他包管理器目录内：${other}`)
    }
  }

  return { ok: true, data: value }
}

/** 小写、统一斜杠、去掉尾部斜杠，用于比较。 */
export function normalizeStoragePath(value: string): string {
  return value.trim().replace(/\//g, '\\').replace(/\\+$/, '').toLocaleLowerCase('en-US')
}

export function isSameStoragePath(left: string, right: string): boolean {
  return normalizeStoragePath(left) === normalizeStoragePath(right)
}

/** child 是否为 parent 的后代（不是同一目录）。 */
export function isStoragePathNested(child: string, parent: string): boolean {
  const normalizedChild = normalizeStoragePath(child)
  const normalizedParent = normalizeStoragePath(parent)

  if (normalizedParent === '') {
    return false
  }

  return normalizedChild !== normalizedParent && normalizedChild.startsWith(`${normalizedParent}\\`)
}

export interface StoragePathFieldState {
  readonly key: StoragePathKey
  readonly label: string
  readonly description: string
  readonly provider: 'scoop' | 'chocolatey'
  readonly kind: 'root' | 'cache'
  readonly scope: 'user' | 'machine'
  readonly path: string
  readonly defaultPath: string
  readonly source: StoragePathSource
  readonly preferredPath: string | null
  readonly editable: boolean
  readonly readOnlyReason: string | null
  readonly requiresElevation: boolean
}

export interface StoragePathState {
  readonly fields: readonly StoragePathFieldState[]
  readonly scoopInstalled: boolean
  readonly chocolateyInstalled: boolean
  readonly checkedAt: string
}

export function findStoragePathField(
  state: StoragePathState,
  key: StoragePathKey
): StoragePathFieldState | undefined {
  return state.fields.find((field) => field.key === key)
}
