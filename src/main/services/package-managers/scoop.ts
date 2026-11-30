import {
  formatPackageRef,
  type InstalledPackage,
  type PackageRef,
  type ProviderInstalledPackages,
  type ProviderStatus
} from '@shared/package-managers'
import { VERSION_PATTERN } from '@shared/software-settings'
import { findExecutable, runScoop, toErrorMessage } from './command'

const SAFE_PACKAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

export interface ScoopCommandOptions {
  readonly version?: string | null
  readonly global?: boolean
}

export function assertSafePackageRef(ref: PackageRef): void {
  const safeId = SAFE_PACKAGE_ID.test(ref.id)
  const safeBucket = ref.bucket === undefined || SAFE_PACKAGE_ID.test(ref.bucket)

  if (!safeId || !safeBucket) {
    throw new Error(`非法的 Scoop 包标识：${formatPackageRef(ref)}`)
  }
}

function versionedRef(ref: PackageRef, version: string | null | undefined): string {
  const base = formatPackageRef(ref)

  if (version === undefined || version === null || version === '') {
    return base
  }

  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`非法的 Scoop 版本：${version}`)
  }

  return `${base}@${version}`
}

export function buildScoopInstallArgs(
  ref: PackageRef,
  options: ScoopCommandOptions = {}
): string[] {
  assertSafePackageRef(ref)
  const args = ['install', versionedRef(ref, options.version)]

  if (options.global === true) {
    args.push('--global')
  }

  return args
}

export function buildScoopUninstallArgs(
  ref: PackageRef,
  options: Pick<ScoopCommandOptions, 'global'> = {}
): string[] {
  assertSafePackageRef(ref)
  const args = ['uninstall', formatPackageRef(ref)]

  if (options.global === true) {
    args.push('--global')
  }

  return args
}

export function buildScoopUpdateArgs(
  ref: PackageRef,
  options: Pick<ScoopCommandOptions, 'global'> = {}
): string[] {
  assertSafePackageRef(ref)
  const args = ['update', formatPackageRef(ref)]

  if (options.global === true) {
    args.push('--global')
  }

  return args
}

export function buildScoopInfoArgs(ref: PackageRef): string[] {
  assertSafePackageRef(ref)
  return ['info', formatPackageRef(ref)]
}

export function parseScoopBucketNames(raw: string): string[] {
  const names: string[] = []

  for (const rawLine of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || /^Name\s+/i.test(line)) {
      continue
    }

    const name = line.split(/\s+/)[0]
    if (name !== undefined && SAFE_PACKAGE_ID.test(name)) {
      names.push(name)
    }
  }

  return names
}

export function buildScoopBucketAddArgs(bucket: string): string[] {
  if (!SAFE_PACKAGE_ID.test(bucket)) {
    throw new Error(`非法的 Scoop bucket：${bucket}`)
  }

  return ['bucket', 'add', bucket]
}

export function parseScoopVersion(raw: string): string | null {
  const match = raw.match(/(\d+\.\d+(?:\.\d+)?)/)

  return match?.[1] ?? null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function parseScoopExport(raw: string): InstalledPackage[] {
  const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))

  if (!isRecord(parsed) || !Array.isArray(parsed.apps)) {
    return []
  }

  const packages: InstalledPackage[] = []

  for (const entry of parsed.apps) {
    if (!isRecord(entry)) {
      continue
    }

    const id = entry.Name
    const version = entry.Version

    if (typeof id === 'string' && id.length > 0) {
      packages.push({
        provider: 'scoop',
        id,
        version: typeof version === 'string' ? version : null
      })
    }
  }

  return packages
}

export async function detectScoop(): Promise<ProviderStatus> {
  const checkedAt = new Date().toISOString()
  const executablePath = await findExecutable('scoop')

  if (executablePath === null) {
    return {
      id: 'scoop',
      mode: 'external',
      installed: false,
      version: null,
      executablePath: null,
      error: null,
      checkedAt
    }
  }

  try {
    const output = await runScoop(['--version'])

    return {
      id: 'scoop',
      mode: 'external',
      installed: true,
      version: parseScoopVersion(output),
      executablePath,
      error: null,
      checkedAt
    }
  } catch (error) {
    return {
      id: 'scoop',
      mode: 'external',
      installed: true,
      version: null,
      executablePath,
      error: toErrorMessage(error),
      checkedAt
    }
  }
}

export async function listInstalledScoop(): Promise<ProviderInstalledPackages> {
  const status = await detectScoop()

  if (!status.installed) {
    return {
      provider: 'scoop',
      packages: [],
      error: status.error ?? '未安装 Scoop。'
    }
  }

  try {
    const output = await runScoop(['export'])

    return {
      provider: 'scoop',
      packages: parseScoopExport(output),
      error: null
    }
  } catch (error) {
    return {
      provider: 'scoop',
      packages: [],
      error: toErrorMessage(error)
    }
  }
}
