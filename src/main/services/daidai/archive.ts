import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import {
  daidaiInstallDirName,
  isSafeRelativePath,
  type DaidaiManifest
} from '@shared/daidai-manifest'
import { runPowerShellScript, type ScriptRunResult } from '../elevation'

export const ARCHIVE_MAX_ENTRIES = 100_000
export const ARCHIVE_MAX_UNCOMPRESSED_BYTES = 2 * 1024 * 1024 * 1024
export const ARCHIVE_TIMEOUT_MS = 30 * 60_000

const INSPECT_TIMEOUT_MS = 5 * 60_000

export interface ArchiveEntry {
  readonly name: string
  readonly length: number
}

export type ArchiveValidation =
  | { readonly ok: true; readonly entries: readonly ArchiveEntry[] }
  | { readonly ok: false; readonly message: string }

export type ArchiveScriptRunner = (
  name: string,
  body: string,
  options: { readonly elevate?: boolean; readonly timeoutMs?: number }
) => Promise<ScriptRunResult>

export interface PortableArchiveInstallOptions {
  readonly manifest: DaidaiManifest
  readonly archivePath: string
  readonly storePath: string
  readonly runner?: ArchiveScriptRunner
  readonly onProgress?: (message: string) => void
}

export interface PortableArchiveInstallResult {
  readonly installPath: string
  readonly executables: readonly string[]
}

export interface ExtractedArchiveInstallOptions {
  readonly storePath: string
  readonly installDirName: string
  readonly version: string
  readonly sourceDir: string
  readonly executables?: readonly string[]
}

function psLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function hasInvalidSegmentCharacter(segment: string): boolean {
  for (const character of segment) {
    const code = character.codePointAt(0) ?? 0

    if (code < 0x20 || code === 0x7f) {
      return true
    }

    if ('<>:"|?*'.includes(character)) {
      return true
    }
  }

  return false
}

/**
 * zip 条目名必须是 Windows 安全的相对路径：拒绝绝对路径、盘符、UNC、`..`/`.`、
 * 非法字符与 NUL。目录条目以 `/` 结尾，允许空段。
 */
export function isSafeArchiveEntryName(name: string): boolean {
  const normalized = name.replace(/\\/g, '/').trim()

  if (normalized === '' || normalized.length > 4096 || normalized.includes('\u0000')) {
    return false
  }

  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    return false
  }

  for (const segment of normalized.split('/')) {
    if (segment === '') {
      continue
    }

    // Windows 会去掉段尾的点和空格，可能让 `.. ` 归一化成 `..`，也可能造成同名覆盖。
    if (/[. ]$/.test(segment)) {
      return false
    }

    const normalizedSegment = segment.replace(/[. ]+$/, '')

    if (normalizedSegment === '' || normalizedSegment === '..') {
      return false
    }

    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(normalizedSegment)) {
      return false
    }

    if (hasInvalidSegmentCharacter(segment)) {
      return false
    }
  }

  return true
}

/** 只读校验条目数量、解压总大小与路径安全；通过后才允许解压。 */
export function validateArchiveEntries(entries: readonly ArchiveEntry[]): ArchiveValidation {
  if (entries.length > ARCHIVE_MAX_ENTRIES) {
    return { ok: false, message: `zip 条目过多（上限 ${String(ARCHIVE_MAX_ENTRIES)}）。` }
  }

  let totalBytes = 0

  for (const entry of entries) {
    if (!Number.isSafeInteger(entry.length) || entry.length < 0) {
      return { ok: false, message: `zip 条目大小无效：${entry.name}` }
    }

    totalBytes += entry.length

    if (totalBytes > ARCHIVE_MAX_UNCOMPRESSED_BYTES) {
      return { ok: false, message: 'zip 解压后总大小超过 2GB 上限。' }
    }

    if (!isSafeArchiveEntryName(entry.name)) {
      return { ok: false, message: `zip 条目路径不安全：${entry.name}` }
    }
  }

  return { ok: true, entries: [...entries] }
}

/** 解析 PowerShell 输出的 NDJSON（每行一个 `{ name, length }`）；格式错误返回 null。 */
export function parseZipEntryLines(raw: string): ArchiveEntry[] | null {
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
  const entries: ArchiveEntry[] = []

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()

    if (trimmed === '') {
      continue
    }

    let parsed: unknown

    try {
      parsed = JSON.parse(trimmed)
    } catch {
      return null
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as { name?: unknown }).name !== 'string' ||
      typeof (parsed as { length?: unknown }).length !== 'number'
    ) {
      return null
    }

    entries.push({
      name: (parsed as { name: string }).name,
      length: (parsed as { length: number }).length
    })
  }

  return entries
}

export function buildZipEntryListScript(zipPath: string, outputPath: string): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    `$archive = [System.IO.Compression.ZipFile]::OpenRead(${psLiteral(zipPath)})`,
    'try {',
    '  $lines = @(foreach ($entry in $archive.Entries) { @{ name = $entry.FullName; length = [long]$entry.Length } | ConvertTo-Json -Compress })',
    `  if ($lines.Count -eq 0) { Set-Content -LiteralPath ${psLiteral(
      outputPath
    )} -Value '' -Encoding utf8 } else { Set-Content -LiteralPath ${psLiteral(
      outputPath
    )} -Value $lines -Encoding utf8 }`,
    '} finally {',
    '  $archive.Dispose()',
    '}'
  ].join('\n')
}

export function buildExpandArchiveScript(zipPath: string, extractDir: string): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    `Expand-Archive -LiteralPath ${psLiteral(zipPath)} -DestinationPath ${psLiteral(
      extractDir
    )} -Force`
  ].join('\n')
}

/** 严格判断 child 位于 parent 内（不包含 parent 自身）。 */
export function isPathWithin(parent: string, child: string): boolean {
  const root = resolve(parent)
  const target = resolve(child)
  const relativePath = relative(root, target)

  return relativePath !== '' && !relativePath.startsWith('..') && !isAbsolute(relativePath)
}

/** stripComponents=1 时要求解压目录只有一个顶层目录，并返回该目录。 */
export async function prepareStripRoot(
  extractDir: string,
  stripComponents: 0 | 1 | undefined
): Promise<string> {
  if (stripComponents !== 1) {
    return extractDir
  }

  const entries = await readdir(extractDir, { withFileTypes: true })
  const directories = entries.filter((entry) => entry.isDirectory())
  const files = entries.filter((entry) => !entry.isDirectory())

  if (directories.length !== 1 || files.length > 0) {
    throw new Error('portable zip 的 stripComponents=1 要求只有一个顶层目录。')
  }

  const onlyDirectory = directories[0]

  if (onlyDirectory === undefined) {
    throw new Error('portable zip 解压后为空。')
  }

  return join(extractDir, onlyDirectory.name)
}

async function moveDirectory(source: string, target: string): Promise<void> {
  try {
    await rename(source, target)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') {
      throw error
    }

    await cp(source, target, { recursive: true })
    await rm(source, { recursive: true, force: true })
  }
}

async function verifyExecutables(
  installPath: string,
  executables: readonly string[]
): Promise<void> {
  for (const executable of executables) {
    if (!isSafeRelativePath(executable)) {
      throw new Error(`清单可执行文件路径不安全：${executable}`)
    }

    const path = join(installPath, executable.replace(/\//g, '\\'))

    if (!isPathWithin(installPath, path)) {
      throw new Error(`清单可执行文件路径越界：${executable}`)
    }

    const info = await stat(path).catch(() => null)

    if (info === null || !info.isFile()) {
      throw new Error(`安装后缺少可执行文件：${executable}`)
    }
  }
}

/**
 * 把解压出的内容移动到 `<store>/<installDirName>/<version>`。
 * 目标已存在时先改名为备份；成功后再删除，任一步失败都恢复旧目录。
 */
export async function installExtractedArchive(
  options: ExtractedArchiveInstallOptions
): Promise<string> {
  const storeRoot = resolve(options.storePath)
  const installRoot = join(storeRoot, options.installDirName)
  const target = join(installRoot, options.version)

  if (!isPathWithin(storeRoot, target)) {
    throw new Error('安装目标路径越界，拒绝写入。')
  }

  await mkdir(installRoot, { recursive: true })

  const existing = await stat(target).catch(() => null)
  const backup =
    existing === null ? null : `${target}.backup-${String(Date.now())}-${String(process.pid)}`

  if (backup !== null && !isPathWithin(storeRoot, backup)) {
    throw new Error('备份路径越界，拒绝写入。')
  }

  if (backup !== null) {
    await rename(target, backup)
  }

  try {
    await moveDirectory(options.sourceDir, target)
    await verifyExecutables(target, options.executables ?? [])

    if (backup !== null) {
      await rm(backup, { recursive: true, force: true }).catch(() => {})
    }

    return target
  } catch (error) {
    await rm(target, { recursive: true, force: true }).catch(() => {})

    if (backup !== null) {
      await rename(backup, target).catch(() => {})
    }

    throw error instanceof Error ? error : new Error(errorMessage(error))
  }
}

/**
 * 下载后的 portable zip 安装流程：只读校验 → 解压到临时目录 → strip → 原子替换目标。
 * 接受注入执行器，测试不运行真实 PowerShell。
 */
export async function installPortableArchive(
  options: PortableArchiveInstallOptions
): Promise<PortableArchiveInstallResult> {
  const manifest = options.manifest

  if (manifest.strategy !== 'portable') {
    throw new Error('只有 portable 清单可以解压安装。')
  }

  const runner = options.runner ?? runPowerShellScript
  const tempDir = await mkdtemp(join(tmpdir(), 'daidai-archive-'))

  try {
    const entriesPath = join(tempDir, 'entries.ndjson')
    options.onProgress?.('读取并校验 zip 目录')
    const inspection = await runner(
      `${manifest.id}-inspect`,
      buildZipEntryListScript(options.archivePath, entriesPath),
      { timeoutMs: INSPECT_TIMEOUT_MS }
    )

    if (!inspection.ok) {
      throw new Error(inspection.error ?? '读取 zip 目录失败。')
    }

    let rawEntries = ''

    try {
      rawEntries = await readFile(entriesPath, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error
      }
    }

    const entries = parseZipEntryLines(rawEntries)

    if (entries === null) {
      throw new Error('无法解析 zip 条目列表。')
    }

    const validation = validateArchiveEntries(entries)

    if (!validation.ok) {
      throw new Error(validation.message)
    }

    const extractDir = join(tempDir, 'extract')
    await mkdir(extractDir, { recursive: true })
    options.onProgress?.('校验通过，正在解压')
    const expansion = await runner(
      `${manifest.id}-expand`,
      buildExpandArchiveScript(options.archivePath, extractDir),
      { timeoutMs: ARCHIVE_TIMEOUT_MS }
    )

    if (!expansion.ok) {
      throw new Error(expansion.error ?? '解压失败。')
    }

    const sourceDir = await prepareStripRoot(extractDir, manifest.stripComponents)
    options.onProgress?.('正在写入安装目录')
    const executables = manifest.executables ?? []
    const installPath = await installExtractedArchive({
      storePath: options.storePath,
      installDirName: daidaiInstallDirName(manifest),
      version: manifest.version,
      sourceDir,
      executables
    })

    return { installPath, executables }
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {})
  }
}
