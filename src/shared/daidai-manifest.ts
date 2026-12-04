/**
 * Daidai 内置直装清单。
 *
 * 清单随应用发布在 `resources/daidai-manifests/*.json`，是唯一可信来源；
 * 渲染器不能传入 URL、哈希、命令或安装参数。
 */

export const DAIDAI_MANIFEST_SCHEMA_VERSION = 1

export type DaidaiStrategy = 'installer' | 'portable'

export type DaidaiInstallerType = 'nsis' | 'msi'

export type DaidaiScope = 'user' | 'machine'

export interface DaidaiUninstallCommand {
  /** 相对安装目录的可执行文件路径；不接受绝对路径或 `..`。 */
  readonly file: string
  readonly args: readonly string[]
}

export interface DaidaiManifest {
  readonly schemaVersion: typeof DAIDAI_MANIFEST_SCHEMA_VERSION
  /** 与软件目录 item id 一致；只允许小写 slug。 */
  readonly id: string
  readonly name: string
  readonly version: string
  readonly strategy: DaidaiStrategy
  /** installer 的执行方式；portable 不声明。 */
  readonly installerType?: DaidaiInstallerType
  readonly scope: DaidaiScope
  readonly arch: 'x64'
  /** 官方 HTTPS 下载地址。 */
  readonly url: string
  /** 小写十六进制 SHA-256。 */
  readonly sha256: string
  readonly sizeBytes: number
  /** installer 静默参数；portable 不使用。 */
  readonly silentArgs?: readonly string[]
  /** 安装到 `<store>/<installDirName>/<version>`；默认使用 id。 */
  readonly installDirName?: string
  /** portable zip 顶层目录层数；0 或 1。 */
  readonly stripComponents?: 0 | 1
  /** 安装后应存在的可执行文件，相对安装目录。 */
  readonly executables?: readonly string[]
  /** installer 的 Authenticode 发布者片段；声明时必须校验。 */
  readonly signaturePublisher?: string
  /** installer 的卸载命令；portable 直接删除目录。 */
  readonly uninstall?: DaidaiUninstallCommand
}

export interface DaidaiManifestSummary {
  readonly id: string
  readonly name: string
  readonly version: string
  readonly strategy: DaidaiStrategy
  readonly scope: DaidaiScope
  readonly sizeBytes: number
}

export type DaidaiManifestValidation =
  | { readonly ok: true; readonly manifest: DaidaiManifest }
  | { readonly ok: false; readonly message: string }

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/
const VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,63}$/
const SHA256_PATTERN = /^[a-f0-9]{64}$/
const MAX_SIZE_BYTES = 2 * 1024 * 1024 * 1024
const MAX_TEXT_LENGTH = 240

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function text(value: unknown, maxLength = MAX_TEXT_LENGTH): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()

  if (
    trimmed === '' ||
    trimmed.length > maxLength ||
    trimmed.includes('\u0000') ||
    trimmed.includes('\r') ||
    trimmed.includes('\n')
  ) {
    return null
  }

  return trimmed
}

/** Windows 相对路径：拒绝绝对路径、盘符、UNC、`..` 段和 NUL。 */
export function isSafeRelativePath(value: string): boolean {
  const normalized = value.replace(/\//g, '\\').trim()

  if (normalized === '' || normalized.length > MAX_TEXT_LENGTH) {
    return false
  }

  if (/^[A-Za-z]:/.test(normalized) || normalized.startsWith('\\')) {
    return false
  }

  if (normalized.includes('\u0000')) {
    return false
  }

  return !normalized.split('\\').some((segment) => segment === '..' || segment === '.')
}

function stringArray(value: unknown, options: { readonly paths?: boolean } = {}): string[] | null {
  if (value === undefined) {
    return []
  }

  if (!Array.isArray(value) || value.length > 64) {
    return null
  }

  const result: string[] = []

  for (const entry of value) {
    const item = text(entry, 512)

    if (item === null) {
      return null
    }

    if (options.paths === true && !isSafeRelativePath(item)) {
      return null
    }

    result.push(item)
  }

  return result
}

function validateUninstall(value: unknown): DaidaiUninstallCommand | null | undefined {
  if (value === undefined) {
    return undefined
  }

  if (!isRecord(value)) {
    return null
  }

  const file = text(value.file)
  const args = stringArray(value.args)

  if (file === null || !isSafeRelativePath(file) || args === null) {
    return null
  }

  return { file, args }
}

export function validateDaidaiManifest(value: unknown): DaidaiManifestValidation {
  if (!isRecord(value)) {
    return { ok: false, message: '清单必须是对象。' }
  }

  if (value.schemaVersion !== DAIDAI_MANIFEST_SCHEMA_VERSION) {
    return { ok: false, message: '清单 schemaVersion 不是 1。' }
  }

  const id = text(value.id, 64)
  if (id === null || !ID_PATTERN.test(id)) {
    return { ok: false, message: '清单 id 只能是小写字母、数字和连字符。' }
  }

  const name = text(value.name)
  if (name === null) {
    return { ok: false, message: '清单缺少有效 name。' }
  }

  const version = text(value.version, 64)
  if (version === null || !VERSION_PATTERN.test(version)) {
    return { ok: false, message: '清单 version 无效。' }
  }

  if (value.strategy !== 'installer' && value.strategy !== 'portable') {
    return { ok: false, message: '清单 strategy 必须是 installer 或 portable。' }
  }

  let installerType: DaidaiInstallerType | undefined
  if (value.strategy === 'installer') {
    if (
      value.installerType !== undefined &&
      value.installerType !== 'nsis' &&
      value.installerType !== 'msi'
    ) {
      return { ok: false, message: '清单 installerType 必须是 nsis 或 msi。' }
    }
    installerType = value.installerType ?? 'nsis'
  } else if (value.installerType !== undefined) {
    return { ok: false, message: '只有 installer 清单可以声明 installerType。' }
  }

  if (value.scope !== 'user' && value.scope !== 'machine') {
    return { ok: false, message: '清单 scope 必须是 user 或 machine。' }
  }

  if (value.arch !== 'x64') {
    return { ok: false, message: '清单 arch 必须是 x64。' }
  }

  const rawUrl = text(value.url, 2048)
  if (rawUrl === null) {
    return { ok: false, message: '清单缺少有效 url。' }
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(rawUrl)
  } catch {
    return { ok: false, message: '清单 url 不是合法 URL。' }
  }

  if (parsedUrl.protocol !== 'https:') {
    return { ok: false, message: '清单 url 必须使用 HTTPS。' }
  }

  if (typeof value.sha256 !== 'string' || !SHA256_PATTERN.test(value.sha256)) {
    return { ok: false, message: '清单 sha256 必须是 64 位小写十六进制。' }
  }

  const sizeBytes = value.sizeBytes
  if (
    typeof sizeBytes !== 'number' ||
    !Number.isSafeInteger(sizeBytes) ||
    sizeBytes <= 0 ||
    sizeBytes > MAX_SIZE_BYTES
  ) {
    return { ok: false, message: '清单 sizeBytes 无效。' }
  }

  const silentArgs = stringArray(value.silentArgs)
  if (silentArgs === null) {
    return { ok: false, message: '清单 silentArgs 无效。' }
  }

  if (value.strategy === 'installer' && silentArgs.length === 0) {
    return { ok: false, message: 'installer 清单必须声明 silentArgs。' }
  }

  let installDirName: string | undefined
  if (value.installDirName !== undefined) {
    const raw = text(value.installDirName, 64)
    if (raw === null || !ID_PATTERN.test(raw)) {
      return { ok: false, message: '清单 installDirName 无效。' }
    }
    installDirName = raw
  }

  let stripComponents: 0 | 1 | undefined
  if (value.stripComponents !== undefined) {
    if (value.strategy !== 'portable') {
      return { ok: false, message: '只有 portable 清单可以声明 stripComponents。' }
    }
    if (value.stripComponents !== 0 && value.stripComponents !== 1) {
      return { ok: false, message: 'stripComponents 只能是 0 或 1。' }
    }
    stripComponents = value.stripComponents
  }

  const executables = stringArray(value.executables, { paths: true })
  if (executables === null) {
    return { ok: false, message: '清单 executables 无效。' }
  }

  let signaturePublisher: string | undefined
  if (value.signaturePublisher !== undefined) {
    const raw = text(value.signaturePublisher)
    if (raw === null) {
      return { ok: false, message: '清单 signaturePublisher 无效。' }
    }
    signaturePublisher = raw
  }

  const uninstall = validateUninstall(value.uninstall)
  if (uninstall === null) {
    return { ok: false, message: '清单 uninstall 无效。' }
  }

  return {
    ok: true,
    manifest: {
      schemaVersion: DAIDAI_MANIFEST_SCHEMA_VERSION,
      id,
      name,
      version,
      strategy: value.strategy,
      ...(installerType === undefined ? {} : { installerType }),
      scope: value.scope,
      arch: 'x64',
      url: rawUrl,
      sha256: value.sha256,
      sizeBytes,
      ...(silentArgs.length > 0 ? { silentArgs } : {}),
      ...(installDirName === undefined ? {} : { installDirName }),
      ...(stripComponents === undefined ? {} : { stripComponents }),
      ...(executables.length > 0 ? { executables } : {}),
      ...(signaturePublisher === undefined ? {} : { signaturePublisher }),
      ...(uninstall === undefined ? {} : { uninstall })
    }
  }
}

export function parseDaidaiManifest(value: unknown): DaidaiManifest | null {
  const result = validateDaidaiManifest(value)
  return result.ok ? result.manifest : null
}

export function daidaiManifestSummary(manifest: DaidaiManifest): DaidaiManifestSummary {
  return {
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    strategy: manifest.strategy,
    scope: manifest.scope,
    sizeBytes: manifest.sizeBytes
  }
}

export function daidaiInstallDirName(manifest: DaidaiManifest): string {
  return manifest.installDirName ?? manifest.id
}
