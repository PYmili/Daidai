import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  EMPTY_STORAGE_PATH_PREFERENCES,
  STORAGE_PATH_DEFINITIONS,
  STORAGE_PATH_KEYS,
  defaultStoragePaths,
  isSameStoragePath,
  mergeStoragePathPreferences,
  parseStoragePathPreferences,
  serializeStoragePathPreferences,
  storagePathDefinition,
  validateStoragePath,
  type StoragePathDefaults,
  type StoragePathDefinition,
  type StoragePathFieldState,
  type StoragePathKey,
  type StoragePathPreferences,
  type StoragePathSource,
  type StoragePathState,
  type StoragePathUpdate,
  type StoragePathValidationContext
} from '@shared/storage-paths'

export interface ResolvedStoragePaths {
  readonly scoopRoot: string
  readonly scoopGlobalRoot: string
  readonly chocolateyRoot: string
  readonly scoopCachePath: string
  readonly chocolateyCachePath: string
}

interface DetectionEnvironment {
  readonly userProfile: string
  readonly programData: string
  readonly temp: string
  readonly systemRoot: string
  readonly programFiles: string
  readonly programFilesX86: string
}

interface ScoopConfigValues {
  readonly rootPath: string | null
  readonly globalPath: string | null
  readonly cachePath: string | null
}

interface ChocolateyConfigValues {
  readonly cacheLocation: string | null
}

interface DetectionResult {
  readonly state: StoragePathState
  readonly resolved: ResolvedStoragePaths
  readonly preferences: StoragePathPreferences
  readonly defaults: StoragePathDefaults
  readonly environment: DetectionEnvironment
}

interface OriginalRootEnvironment {
  readonly SCOOP: string | undefined
  readonly SCOOP_GLOBAL: string | undefined
  readonly ChocolateyInstall: string | undefined
}

let cachedResolved: ResolvedStoragePaths | null = null
let cachedPreferences: StoragePathPreferences = EMPTY_STORAGE_PATH_PREFERENCES
let originalRootEnvironment: OriginalRootEnvironment | null = null
const appliedRootEnvironment = new Set<keyof OriginalRootEnvironment>()

function cleanValue(value: string | undefined): string | null {
  if (value === undefined) {
    return null
  }

  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function cleanEnvironmentValue(name: string): string | null {
  return cleanValue(process.env[name])
}

/**
 * 读取底座根目录环境变量。Daidai 自己写入的值不算外部配置，
 * 否则保存偏好后再次检测/恢复默认会把自己的写入误判成用户环境。
 */
function externalRootEnvironmentValue(
  name: 'SCOOP' | 'SCOOP_GLOBAL' | 'ChocolateyInstall'
): string | null {
  if (appliedRootEnvironment.has(name) && originalRootEnvironment !== null) {
    return cleanValue(originalRootEnvironment[name])
  }

  return cleanEnvironmentValue(name)
}

function detectionEnvironment(): DetectionEnvironment {
  const userProfile = cleanEnvironmentValue('USERPROFILE') ?? homedir()

  return {
    userProfile,
    programData: cleanEnvironmentValue('ProgramData') ?? 'C:\\ProgramData',
    temp: cleanEnvironmentValue('TEMP') ?? cleanEnvironmentValue('TMP') ?? 'C:\\Windows\\Temp',
    systemRoot: cleanEnvironmentValue('SystemRoot') ?? 'C:\\Windows',
    programFiles: cleanEnvironmentValue('ProgramFiles') ?? 'C:\\Program Files',
    programFilesX86: cleanEnvironmentValue('ProgramFiles(x86)') ?? 'C:\\Program Files (x86)'
  }
}

export function storagePathsFilePath(userDataPath: string): string {
  const override = cleanEnvironmentValue('DAIDAI_E2E_STORAGE_PATHS_FILE')
  return override ?? join(userDataPath, 'storage-paths.json')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function optionalString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

async function readOptionalFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

export async function readStoragePathPreferences(
  userDataPath: string
): Promise<StoragePathPreferences> {
  const raw = await readOptionalFile(storagePathsFilePath(userDataPath))

  if (raw === null) {
    return EMPTY_STORAGE_PATH_PREFERENCES
  }

  try {
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))
    return parseStoragePathPreferences(parsed)
  } catch {
    await rename(
      storagePathsFilePath(userDataPath),
      `${storagePathsFilePath(userDataPath)}.corrupt-${String(Date.now())}`
    ).catch(() => {})
    return EMPTY_STORAGE_PATH_PREFERENCES
  }
}

async function writeStoragePathPreferences(
  userDataPath: string,
  preferences: StoragePathPreferences
): Promise<void> {
  const file = storagePathsFilePath(userDataPath)
  await mkdir(dirname(file), { recursive: true })
  const tempPath = `${file}.${String(process.pid)}.${String(Date.now())}.tmp`
  await writeFile(tempPath, serializeStoragePathPreferences(preferences), 'utf8')
  await rename(tempPath, file)
}

async function readScoopConfig(userProfile: string): Promise<ScoopConfigValues> {
  const raw = await readOptionalFile(join(userProfile, '.config', 'scoop', 'config.json'))

  if (raw === null) {
    return { rootPath: null, globalPath: null, cachePath: null }
  }

  try {
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))

    if (!isRecord(parsed)) {
      return { rootPath: null, globalPath: null, cachePath: null }
    }

    return {
      rootPath: optionalString(parsed.root_path),
      globalPath: optionalString(parsed.global_path),
      cachePath: optionalString(parsed.cache_path)
    }
  } catch {
    return { rootPath: null, globalPath: null, cachePath: null }
  }
}

function xmlAttribute(tag: string, name: string): string | null {
  const doubleQuoted = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)
  if (doubleQuoted !== null) {
    return optionalString(doubleQuoted[1])
  }

  const singleQuoted = new RegExp(`${name}\\s*=\\s*'([^']*)'`, 'i').exec(tag)
  return singleQuoted === null ? null : optionalString(singleQuoted[1])
}

/** Chocolatey 配置文件为 XML；只读取 cacheLocation，不写回。 */
function parseChocolateyCacheLocation(raw: string): string | null {
  const tags = raw.match(/<add\b[^>]*>/gi) ?? []

  for (const tag of tags) {
    const key = xmlAttribute(tag, 'key')
    if (key !== null && key.toLocaleLowerCase('en-US') === 'cachelocation') {
      return xmlAttribute(tag, 'value')
    }
  }

  return null
}

async function readChocolateyConfig(chocolateyRoot: string): Promise<ChocolateyConfigValues> {
  const raw = await readOptionalFile(join(chocolateyRoot, 'config', 'chocolatey.config'))

  if (raw === null) {
    return { cacheLocation: null }
  }

  return { cacheLocation: parseChocolateyCacheLocation(raw) }
}

function isScoopInstalled(root: string): boolean {
  return (
    existsSync(join(root, 'shims', 'scoop.cmd')) || existsSync(join(root, 'shims', 'scoop.ps1'))
  )
}

function isChocolateyInstalled(root: string): boolean {
  return existsSync(join(root, 'bin', 'choco.exe'))
}

interface BasePath {
  readonly path: string
  readonly source: StoragePathSource
}

function resolveBasePath(
  environmentValue: string | null,
  configValue: string | null,
  defaultPath: string
): BasePath {
  if (environmentValue !== null) {
    return { path: environmentValue, source: 'env' }
  }

  if (configValue !== null) {
    return { path: configValue, source: 'config' }
  }

  return { path: defaultPath, source: 'default' }
}

function resolveRootPath(
  preference: string | null,
  base: BasePath,
  baseInstalled: boolean
): BasePath {
  if (preference !== null && !baseInstalled) {
    return { path: preference, source: 'preference' }
  }

  return base
}

function resolveCachePath(
  preference: string | null,
  environmentValue: string | null,
  configValue: string | null,
  defaultPath: string
): BasePath {
  if (preference !== null) {
    return { path: preference, source: 'preference' }
  }

  return resolveBasePath(environmentValue, configValue, defaultPath)
}

function rootReadOnlyReason(definition: StoragePathDefinition, installed: boolean): string | null {
  if (!installed || definition.kind !== 'root') {
    return null
  }

  if (definition.provider === 'scoop') {
    return 'Scoop 已安装；更改根目录不会迁移已有软件，因此只读。'
  }

  return 'Chocolatey 已安装；更改安装根目录需要重装底座，因此只读。'
}

function buildField(
  definition: StoragePathDefinition,
  base: BasePath,
  defaultPath: string,
  preferredPath: string | null,
  providerInstalled: boolean
): StoragePathFieldState {
  const readOnlyReason = rootReadOnlyReason(definition, providerInstalled)

  return {
    key: definition.key,
    label: definition.label,
    description: definition.description,
    provider: definition.provider,
    kind: definition.kind,
    scope: definition.scope,
    path: base.path,
    defaultPath,
    source: base.source,
    preferredPath,
    editable: definition.kind === 'cache' || !providerInstalled,
    readOnlyReason,
    requiresElevation: definition.requiresElevation
  }
}

async function detectStoragePaths(userDataPath: string): Promise<DetectionResult> {
  const preferences = await readStoragePathPreferences(userDataPath)
  const environment = detectionEnvironment()
  const defaults = defaultStoragePaths(environment)

  const [scoopConfig, baseChocolateyInstalled] = await Promise.all([
    readScoopConfig(environment.userProfile),
    Promise.resolve(
      isChocolateyInstalled(
        externalRootEnvironmentValue('ChocolateyInstall') ?? defaults.chocolateyRoot
      )
    )
  ])

  const baseScoopRoot = resolveBasePath(
    externalRootEnvironmentValue('SCOOP'),
    scoopConfig.rootPath,
    defaults.scoopRoot
  )
  const baseScoopGlobalRoot = resolveBasePath(
    externalRootEnvironmentValue('SCOOP_GLOBAL'),
    scoopConfig.globalPath,
    defaults.scoopGlobalRoot
  )
  const baseChocolateyRoot = resolveBasePath(
    externalRootEnvironmentValue('ChocolateyInstall'),
    null,
    defaults.chocolateyRoot
  )

  const baseScoopInstalled = isScoopInstalled(baseScoopRoot.path)

  const scoopRoot = resolveRootPath(preferences.scoopRoot, baseScoopRoot, baseScoopInstalled)
  const scoopGlobalRoot = resolveRootPath(
    preferences.scoopGlobalRoot,
    baseScoopGlobalRoot,
    baseScoopInstalled
  )
  const chocolateyRoot = resolveRootPath(
    preferences.chocolateyRoot,
    baseChocolateyRoot,
    baseChocolateyInstalled
  )

  const scoopInstalled = isScoopInstalled(scoopRoot.path)
  const chocolateyInstalled = isChocolateyInstalled(chocolateyRoot.path)
  const chocolateyConfig = await readChocolateyConfig(chocolateyRoot.path)

  const scoopCachePath = resolveCachePath(
    preferences.scoopCachePath,
    cleanEnvironmentValue('SCOOP_CACHE'),
    scoopConfig.cachePath,
    join(scoopRoot.path, 'cache')
  )
  const chocolateyCachePath = resolveCachePath(
    preferences.chocolateyCachePath,
    null,
    chocolateyConfig.cacheLocation,
    defaults.chocolateyCachePath
  )

  const fields = STORAGE_PATH_DEFINITIONS.map((definition): StoragePathFieldState => {
    switch (definition.key) {
      case 'scoopRoot':
        return buildField(
          definition,
          scoopRoot,
          defaults.scoopRoot,
          preferences.scoopRoot,
          scoopInstalled
        )
      case 'scoopGlobalRoot':
        return buildField(
          definition,
          scoopGlobalRoot,
          defaults.scoopGlobalRoot,
          preferences.scoopGlobalRoot,
          scoopInstalled
        )
      case 'chocolateyRoot':
        return buildField(
          definition,
          chocolateyRoot,
          defaults.chocolateyRoot,
          preferences.chocolateyRoot,
          chocolateyInstalled
        )
      case 'scoopCachePath':
        return buildField(
          definition,
          scoopCachePath,
          join(scoopRoot.path, 'cache'),
          preferences.scoopCachePath,
          scoopInstalled
        )
      case 'chocolateyCachePath':
        return buildField(
          definition,
          chocolateyCachePath,
          defaults.chocolateyCachePath,
          preferences.chocolateyCachePath,
          chocolateyInstalled
        )
    }
  })

  return {
    state: {
      fields,
      scoopInstalled,
      chocolateyInstalled,
      checkedAt: new Date().toISOString()
    },
    resolved: {
      scoopRoot: scoopRoot.path,
      scoopGlobalRoot: scoopGlobalRoot.path,
      chocolateyRoot: chocolateyRoot.path,
      scoopCachePath: scoopCachePath.path,
      chocolateyCachePath: chocolateyCachePath.path
    },
    preferences,
    defaults,
    environment
  }
}

export function resolveStoragePathsSync(): ResolvedStoragePaths {
  const environment = detectionEnvironment()
  const defaults = defaultStoragePaths(environment)
  const scoopRoot = externalRootEnvironmentValue('SCOOP') ?? defaults.scoopRoot
  const scoopCachePath = cleanEnvironmentValue('SCOOP_CACHE') ?? join(scoopRoot, 'cache')

  return {
    scoopRoot,
    scoopGlobalRoot: externalRootEnvironmentValue('SCOOP_GLOBAL') ?? defaults.scoopGlobalRoot,
    chocolateyRoot: externalRootEnvironmentValue('ChocolateyInstall') ?? defaults.chocolateyRoot,
    scoopCachePath,
    chocolateyCachePath: defaults.chocolateyCachePath
  }
}

/** 命令执行使用的同步快照；未初始化时按环境变量/默认值回退。 */
export function currentStoragePaths(): ResolvedStoragePaths {
  return cachedResolved ?? resolveStoragePathsSync()
}

export function currentStoragePathPreferences(): StoragePathPreferences {
  return cachedPreferences
}

function captureOriginalRootEnvironment(): OriginalRootEnvironment {
  if (originalRootEnvironment === null) {
    originalRootEnvironment = {
      SCOOP: process.env.SCOOP,
      SCOOP_GLOBAL: process.env.SCOOP_GLOBAL,
      ChocolateyInstall: process.env.ChocolateyInstall
    }
  }

  return originalRootEnvironment
}

function setRootEnvironmentVariable(
  name: 'SCOOP' | 'SCOOP_GLOBAL' | 'ChocolateyInstall',
  original: string | undefined,
  preferred: string | null
): void {
  if (preferred !== null) {
    process.env[name] = preferred
    appliedRootEnvironment.add(name)
    return
  }

  // 只回滚本进程写入过的变量；不要覆盖用户/测试在外部设置的环境变量。
  if (!appliedRootEnvironment.has(name)) {
    return
  }

  appliedRootEnvironment.delete(name)

  if (original === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = original
  }
}

/** 只在安全时把偏好写回进程环境；E2E 可显式跳过。 */
function applyStoragePathsToProcess(state: StoragePathState): void {
  if (process.env.DAIDAI_E2E_SKIP_STORAGE_PATH_APPLY === '1') {
    return
  }

  const original = captureOriginalRootEnvironment()
  const byKey = new Map<StoragePathKey, StoragePathFieldState>(
    state.fields.map((field) => [field.key, field])
  )

  const scoopRoot = byKey.get('scoopRoot')
  const scoopGlobalRoot = byKey.get('scoopGlobalRoot')
  const chocolateyRoot = byKey.get('chocolateyRoot')

  setRootEnvironmentVariable(
    'SCOOP',
    original.SCOOP,
    scoopRoot?.source === 'preference' ? scoopRoot.path : null
  )
  setRootEnvironmentVariable(
    'SCOOP_GLOBAL',
    original.SCOOP_GLOBAL,
    scoopGlobalRoot?.source === 'preference' ? scoopGlobalRoot.path : null
  )
  setRootEnvironmentVariable(
    'ChocolateyInstall',
    original.ChocolateyInstall,
    chocolateyRoot?.source === 'preference' ? chocolateyRoot.path : null
  )
}

export async function getStoragePathState(userDataPath: string): Promise<StoragePathState> {
  const detected = await detectStoragePaths(userDataPath)
  cachedResolved = detected.resolved
  cachedPreferences = detected.preferences
  applyStoragePathsToProcess(detected.state)

  return detected.state
}

/** 确保命令执行与检测共享同一份已应用路径。 */
export async function ensureStoragePaths(userDataPath: string): Promise<StoragePathState> {
  return getStoragePathState(userDataPath)
}

function candidateValues(
  state: StoragePathState,
  preferences: StoragePathPreferences
): Record<StoragePathKey, string> {
  const values = {} as Record<StoragePathKey, string>

  for (const field of state.fields) {
    const preferred = preferences[field.key]
    values[field.key] = preferred !== null && field.editable ? preferred : field.path
  }

  return values
}

function validationContext(
  environment: DetectionEnvironment,
  values: Record<StoragePathKey, string>,
  exclude: StoragePathKey
): StoragePathValidationContext {
  return {
    systemRoot: environment.systemRoot,
    programFiles: environment.programFiles,
    programFilesX86: environment.programFilesX86,
    programData: environment.programData,
    userProfile: environment.userProfile,
    otherPaths: STORAGE_PATH_KEYS.filter((key) => key !== exclude).map((key) => values[key])
  }
}

async function assertTargetDirectoryUsable(
  target: string,
  field: StoragePathFieldState
): Promise<void> {
  if (isSameStoragePath(target, field.path)) {
    return
  }

  const stats = await stat(target).catch(() => null)

  if (stats === null) {
    // 机器级目录由提权脚本创建；用户级目录在这里创建并做可写探测。
    if (field.scope === 'machine') {
      return
    }

    await mkdir(target, { recursive: true })
  } else {
    if (!stats.isDirectory()) {
      throw new Error(`目标路径已存在但不是目录：${target}`)
    }

    if (field.kind === 'root') {
      const entries = await readdir(target)
      if (entries.length > 0) {
        throw new Error(`根目录必须为空或不存在的目录；目标非空：${target}`)
      }
    }
  }

  if (field.scope === 'user') {
    const probe = join(target, `.daidai-probe-${String(process.pid)}-${String(Date.now())}`)

    try {
      await writeFile(probe, '', 'utf8')
    } catch {
      throw new Error(`目标目录不可写：${target}`)
    } finally {
      await rm(probe, { force: true }).catch(() => {})
    }
  }
}

function sameNullablePath(left: string | null, right: string | null): boolean {
  if (left === null || right === null) {
    return left === right
  }

  return isSameStoragePath(left, right)
}

export async function setStoragePathPreferences(
  userDataPath: string,
  update: StoragePathUpdate
): Promise<StoragePathState> {
  const detected = await detectStoragePaths(userDataPath)
  const merged = mergeStoragePathPreferences(detected.preferences, update)
  const values = candidateValues(detected.state, merged)

  for (const key of STORAGE_PATH_KEYS) {
    if (update[key] === undefined) {
      continue
    }

    const definition = storagePathDefinition(key)
    const field = detected.state.fields.find((entry) => entry.key === key)

    if (field === undefined) {
      throw new Error(`未知的安装位置：${key}`)
    }

    const next = merged[key]
    const previous = detected.preferences[key]

    if (definition.kind === 'root' && !field.editable && !sameNullablePath(next, previous)) {
      if (field.source !== 'preference') {
        // 偏好未生效时只允许清除，不允许写入新的锁定路径。
        if (next !== null) {
          throw new Error(`${field.label} 已锁定：${field.readOnlyReason ?? '当前不可修改。'}`)
        }
      } else {
        const target = next ?? detected.defaults[key]
        if (!isSameStoragePath(target, field.path)) {
          throw new Error(`${field.label} 已锁定：${field.readOnlyReason ?? '当前不可修改。'}`)
        }
      }
    }

    if (next === null) {
      continue
    }

    const validated = validateStoragePath(
      next,
      validationContext(detected.environment, values, key)
    )

    if (!validated.ok) {
      throw new Error(`${field.label}：${validated.error.message}`)
    }

    await assertTargetDirectoryUsable(validated.data, field)
  }

  await writeStoragePathPreferences(userDataPath, merged)

  return getStoragePathState(userDataPath)
}

export async function resetStoragePathPreferences(userDataPath: string): Promise<StoragePathState> {
  const update: StoragePathUpdate = {
    scoopRoot: null,
    scoopGlobalRoot: null,
    chocolateyRoot: null,
    scoopCachePath: null,
    chocolateyCachePath: null
  }

  return setStoragePathPreferences(userDataPath, update)
}

/** 仅供单元测试：清空模块级缓存与原始环境快照。 */
export function _resetStoragePathStateForTests(): void {
  cachedResolved = null
  cachedPreferences = EMPTY_STORAGE_PATH_PREFERENCES
  originalRootEnvironment = null
  appliedRootEnvironment.clear()
}
