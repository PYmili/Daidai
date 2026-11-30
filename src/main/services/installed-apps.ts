import { existsSync, readFileSync } from 'node:fs'
import type { SoftwareItem } from '@shared/catalog'
import {
  detectionRuleFor,
  matchesDetectedName,
  matchesDetectedPublisher,
  sortDetectionEvidence
} from '@shared/detection'
import type { DetectionEvidence } from '@shared/environment-scan'
import { runPowerShellCommand } from './package-managers/command'

export interface UninstallEntry {
  readonly displayName: string
  readonly displayVersion: string | null
  readonly publisher: string | null
  readonly installLocation: string | null
  readonly displayIcon: string | null
}

export interface AppPathEntry {
  readonly executableName: string
  readonly path: string
}

export interface StartMenuEntry {
  readonly name: string
  readonly target: string
}

export interface WindowsInventory {
  readonly uninstall: readonly UninstallEntry[]
  readonly appPaths: readonly AppPathEntry[]
  readonly startMenu: readonly StartMenuEntry[]
}

export interface WindowsInventoryResult {
  readonly inventory: WindowsInventory
  readonly error: string | null
}

export interface DetectedWindowsSoftware {
  readonly itemId: string
  readonly evidence: readonly DetectionEvidence[]
}

export interface DetectWindowsSoftwareOptions {
  readonly fileExists?: (path: string) => boolean
  readonly env?: NodeJS.ProcessEnv
  /** E2E 夹具模式下跳过 knownPaths，避免读到宿主机真实 Program Files。 */
  readonly skipKnownPaths?: boolean
}

const MAX_UNINSTALL_ENTRIES = 2000
const MAX_APP_PATH_ENTRIES = 2000
const MAX_START_MENU_ENTRIES = 3000
const MAX_EVIDENCE_PER_ITEM = 6

const EXECUTABLE_EXTENSIONS = new Set(['.exe', '.com', '.bat', '.cmd'])
const IGNORED_SHORTCUT_TARGETS = new Set([
  'uninstall.exe',
  'setup.exe',
  'update.exe',
  'msiexec.exe'
])

export const EMPTY_WINDOWS_INVENTORY: WindowsInventory = {
  uninstall: [],
  appPaths: [],
  startMenu: []
}

/**
 * 固定只读脚本：一次查询卸载注册表、App Paths 与开始菜单快捷方式目标。
 * 单个注册表项或快捷方式失败不影响其他条目。
 */
const WINDOWS_INVENTORY_SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'

function Get-TextValue($value) {
  if ($null -eq $value) { return $null }
  if ($value -is [string]) {
    $trimmed = $value.Trim()
    if ($trimmed.Length -eq 0) { return $null }
    return $trimmed
  }
  return [string]$value
}

$uninstall = New-Object System.Collections.ArrayList
$uninstallRoots = @(
  'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKCU:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
)
foreach ($root in $uninstallRoots) {
  Get-ChildItem -Path $root -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $props = Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction Stop
      $displayName = Get-TextValue $props.DisplayName
      if ($null -eq $displayName) { return }
      if ($props.SystemComponent -eq 1) { return }
      if (-not [string]::IsNullOrEmpty($props.ParentKeyName)) { return }
      if (-not [string]::IsNullOrEmpty($props.ParentDisplayName)) { return }
      if (-not [string]::IsNullOrEmpty($props.ReleaseType)) { return }
      [void]$uninstall.Add([pscustomobject]@{
        displayName = $displayName
        displayVersion = Get-TextValue $props.DisplayVersion
        publisher = Get-TextValue $props.Publisher
        installLocation = Get-TextValue $props.InstallLocation
        displayIcon = Get-TextValue $props.DisplayIcon
      })
    } catch {
    }
  }
}

$appPaths = New-Object System.Collections.ArrayList
$appPathRoots = @(
  'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths',
  'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths',
  'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths',
  'HKCU:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths'
)
foreach ($root in $appPathRoots) {
  Get-ChildItem -Path $root -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $props = Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction Stop
      $target = Get-TextValue $props.'(default)'
      if ($null -eq $target) { return }
      [void]$appPaths.Add([pscustomobject]@{
        executableName = $_.PSChildName
        path = $target
      })
    } catch {
    }
  }
}

$startMenu = New-Object System.Collections.ArrayList
$shell = New-Object -ComObject WScript.Shell
$menuRoots = @(
  [Environment]::GetFolderPath('CommonStartMenu'),
  [Environment]::GetFolderPath('StartMenu')
) | Where-Object { -not [string]::IsNullOrEmpty($_) } | Select-Object -Unique
foreach ($menuRoot in $menuRoots) {
  $programs = Join-Path $menuRoot 'Programs'
  if (-not (Test-Path -LiteralPath $programs)) { continue }
  Get-ChildItem -LiteralPath $programs -Filter '*.lnk' -File -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $shortcut = $shell.CreateShortcut($_.FullName)
      $target = Get-TextValue $shortcut.TargetPath
      [void]$startMenu.Add([pscustomobject]@{
        name = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
        target = $target
      })
    } catch {
    }
  }
}

[pscustomobject]@{
  uninstall = @($uninstall)
  appPaths = @($appPaths)
  startMenu = @($startMenu)
} | ConvertTo-Json -Compress -Depth 5
`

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

function entries(value: unknown): readonly unknown[] {
  if (Array.isArray(value)) {
    return value
  }

  return value === undefined || value === null ? [] : [value]
}

/** 去掉 DisplayIcon 的引号与末尾 `,-N` 图标索引。 */
export function normalizeDisplayIcon(raw: string): string | null {
  let value = raw.trim()
  const indexMatch = /,\s*(-?\d+)\s*$/.exec(value)

  if (indexMatch !== null) {
    value = value.slice(0, indexMatch.index).trim()
  }

  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    value = value.slice(1, -1).trim()
  }

  return value === '' ? null : value
}

function dedupeKey(parts: readonly string[]): string {
  return parts.map((part) => part.toLocaleLowerCase('en-US')).join('\u0000')
}

function parseUninstallEntries(value: unknown): UninstallEntry[] {
  const result: UninstallEntry[] = []
  const seen = new Set<string>()

  for (const entry of entries(value)) {
    if (result.length >= MAX_UNINSTALL_ENTRIES) {
      break
    }

    if (!isRecord(entry)) {
      continue
    }

    const displayName = textOrNull(entry.displayName)
    if (displayName === null) {
      continue
    }

    const displayVersion = textOrNull(entry.displayVersion)
    const publisher = textOrNull(entry.publisher)
    const installLocation = textOrNull(entry.installLocation)
    const displayIcon = textOrNull(entry.displayIcon)
    const key = dedupeKey([
      displayName,
      displayVersion ?? '',
      installLocation ?? '',
      displayIcon ?? ''
    ])

    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    result.push({
      displayName,
      displayVersion,
      publisher,
      installLocation,
      displayIcon: displayIcon === null ? null : normalizeDisplayIcon(displayIcon)
    })
  }

  return result
}

function parseAppPaths(value: unknown): AppPathEntry[] {
  const result: AppPathEntry[] = []
  const seen = new Set<string>()

  for (const entry of entries(value)) {
    if (result.length >= MAX_APP_PATH_ENTRIES) {
      break
    }

    if (!isRecord(entry)) {
      continue
    }

    const executableName = textOrNull(entry.executableName)
    const path = textOrNull(entry.path)

    if (executableName === null || path === null) {
      continue
    }

    const key = dedupeKey([executableName, path])
    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    result.push({ executableName, path })
  }

  return result
}

function parseStartMenu(value: unknown): StartMenuEntry[] {
  const result: StartMenuEntry[] = []
  const seen = new Set<string>()

  for (const entry of entries(value)) {
    if (result.length >= MAX_START_MENU_ENTRIES) {
      break
    }

    if (!isRecord(entry)) {
      continue
    }

    const name = textOrNull(entry.name)
    if (name === null) {
      continue
    }

    const target = textOrNull(entry.target) ?? ''
    const key = dedupeKey([name, target])

    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    result.push({ name, target })
  }

  return result
}

/** 解析 PowerShell/夹具输出的 JSON；BOM、单对象与空输入都安全。 */
export function parseWindowsInventory(raw: string): WindowsInventory {
  const text = raw.replace(/^\uFEFF/, '').trim()

  if (text === '') {
    return EMPTY_WINDOWS_INVENTORY
  }

  const parsed: unknown = JSON.parse(text)

  if (!isRecord(parsed)) {
    return EMPTY_WINDOWS_INVENTORY
  }

  return {
    uninstall: parseUninstallEntries(parsed.uninstall),
    appPaths: parseAppPaths(parsed.appPaths),
    startMenu: parseStartMenu(parsed.startMenu)
  }
}

/**
 * 读取 Windows 软件清单。E2E 通过 `DAIDAI_E2E_DETECTION_FILE` 注入夹具；
 * 生产环境使用固定只读 PowerShell 查询，失败只降级为空清单。
 */
export async function readWindowsInventory(): Promise<WindowsInventoryResult> {
  const fixtureFile = process.env.DAIDAI_E2E_DETECTION_FILE

  if (typeof fixtureFile === 'string' && fixtureFile.trim() !== '') {
    try {
      return {
        inventory: parseWindowsInventory(readFileSync(fixtureFile, 'utf8')),
        error: null
      }
    } catch {
      return {
        inventory: EMPTY_WINDOWS_INVENTORY,
        error: '检测夹具读取失败'
      }
    }
  }

  let output: string

  try {
    output = await runPowerShellCommand(WINDOWS_INVENTORY_SCRIPT)
  } catch {
    return {
      inventory: EMPTY_WINDOWS_INVENTORY,
      error: 'Windows 系统软件清单读取失败'
    }
  }

  try {
    return { inventory: parseWindowsInventory(output), error: null }
  } catch {
    return {
      inventory: EMPTY_WINDOWS_INVENTORY,
      error: 'Windows 系统软件清单解析失败'
    }
  }
}

/** 展开 `%VAR%`（大小写不敏感）；缺失变量与 UNC/网络路径返回 null。 */
export function expandWindowsPath(
  value: string,
  env: NodeJS.ProcessEnv = process.env
): string | null {
  let path = value.trim()

  if (path.length >= 2 && path.startsWith('"') && path.endsWith('"')) {
    path = path.slice(1, -1).trim()
  }

  if (path === '' || /^[\\/]{2}/.test(path)) {
    return null
  }

  const envByLowerName = new Map<string, string>()

  for (const [name, entry] of Object.entries(env)) {
    if (entry !== undefined) {
      envByLowerName.set(name.toLocaleLowerCase('en-US'), entry)
    }
  }

  let missing = false
  const expanded = path.replace(/%([^%]+)%/g, (match: string, name: string): string => {
    const resolved = envByLowerName.get(name.toLocaleLowerCase('en-US'))

    if (resolved === undefined) {
      missing = true
      return match
    }

    return resolved
  })

  if (missing || expanded === '' || /^[\\/]{2}/.test(expanded)) {
    return null
  }

  return expanded
}

function windowsBasename(value: string): string {
  const trimmed = value.replace(/[\\/]+$/, '')
  const index = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'))
  return index >= 0 ? trimmed.slice(index + 1) : trimmed
}

function windowsExtension(value: string): string {
  const base = windowsBasename(value)
  const dot = base.lastIndexOf('.')
  return dot < 0 ? '' : base.slice(dot).toLocaleLowerCase('en-US')
}

function lower(value: string): string {
  return value.toLocaleLowerCase('en-US')
}

function isIgnoredShortcutTarget(target: string): boolean {
  const base = lower(windowsBasename(target))

  if (base === '' || base.endsWith('.lnk')) {
    return true
  }

  if (base.startsWith('unins') && base.endsWith('.exe')) {
    return true
  }

  return IGNORED_SHORTCUT_TARGETS.has(base)
}

/**
 * 只读匹配：把系统清单中的证据映射到软件目录项。
 * 所有路径存在性由注入的 `fileExists` 决定，不执行命令、不写文件。
 */
export function detectWindowsSoftware(
  catalog: readonly SoftwareItem[],
  inventory: WindowsInventory,
  options: DetectWindowsSoftwareOptions = {}
): DetectedWindowsSoftware[] {
  const fileExists = options.fileExists ?? existsSync
  const env = options.env ?? process.env
  const detected: DetectedWindowsSoftware[] = []

  for (const item of catalog) {
    const rule = detectionRuleFor(item)
    const executables = rule.executables.map(lower)
    const evidence: DetectionEvidence[] = []

    for (const entry of inventory.appPaths) {
      const resolved = expandWindowsPath(entry.path, env)

      if (resolved === null) {
        continue
      }

      const keyName = lower(entry.executableName)
      const baseName = lower(windowsBasename(resolved))

      if (!executables.includes(keyName) && !executables.includes(baseName)) {
        continue
      }

      if (!EXECUTABLE_EXTENSIONS.has(windowsExtension(resolved)) || !fileExists(resolved)) {
        continue
      }

      evidence.push({
        source: 'app-paths',
        provider: null,
        name: entry.executableName,
        version: null,
        path: resolved,
        detail: null
      })
    }

    for (const entry of inventory.uninstall) {
      if (!matchesDetectedName(entry.displayName, rule.uninstallNames, rule.uninstallExcludes)) {
        continue
      }

      if (!matchesDetectedPublisher(entry.publisher, rule.publishers)) {
        continue
      }

      const installLocation =
        entry.installLocation === null ? null : expandWindowsPath(entry.installLocation, env)
      const iconPath = entry.displayIcon === null ? null : normalizeDisplayIcon(entry.displayIcon)
      const displayIcon = iconPath === null ? null : expandWindowsPath(iconPath, env)
      const displayIconExecutable =
        displayIcon !== null && EXECUTABLE_EXTENSIONS.has(windowsExtension(displayIcon))
          ? displayIcon
          : null
      const existingPath = [installLocation, displayIconExecutable].find(
        (candidate) => candidate !== null && fileExists(candidate)
      )

      if (existingPath === undefined || existingPath === null) {
        continue
      }

      evidence.push({
        source: 'uninstall-registry',
        provider: null,
        name: entry.displayName,
        version: entry.displayVersion,
        path: existingPath,
        detail: entry.publisher
      })
    }

    for (const entry of inventory.startMenu) {
      const target = entry.target === '' ? null : expandWindowsPath(entry.target, env)

      if (
        target === null ||
        isIgnoredShortcutTarget(target) ||
        !EXECUTABLE_EXTENSIONS.has(windowsExtension(target)) ||
        !fileExists(target)
      ) {
        continue
      }

      const targetMatchesExecutable = executables.includes(lower(windowsBasename(target)))
      const nameMatchesShortcut = matchesDetectedName(
        entry.name,
        rule.shortcutNames,
        rule.uninstallExcludes
      )

      if (!targetMatchesExecutable && !nameMatchesShortcut) {
        continue
      }

      evidence.push({
        source: 'start-menu',
        provider: null,
        name: entry.name,
        version: null,
        path: target,
        detail: null
      })
    }

    if (options.skipKnownPaths !== true) {
      for (const knownPath of rule.knownPaths) {
        const resolved = expandWindowsPath(knownPath, env)

        if (resolved === null || !fileExists(resolved)) {
          continue
        }

        evidence.push({
          source: 'known-path',
          provider: null,
          name: windowsBasename(resolved),
          version: null,
          path: resolved,
          detail: null
        })
      }
    }

    if (evidence.length === 0) {
      continue
    }

    detected.push({
      itemId: item.id,
      evidence: sortDetectionEvidence(evidence).slice(0, MAX_EVIDENCE_PER_ITEM)
    })
  }

  return detected
}
