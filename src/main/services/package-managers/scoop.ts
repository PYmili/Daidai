import {
  formatPackageRef,
  type InstalledPackage,
  type PackageRef,
  type ProviderInstalledPackages,
  type ProviderStatus
} from '@shared/package-managers'
import { findExecutable, runScoop, toErrorMessage } from './command'

const SAFE_PACKAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

export function assertSafePackageRef(ref: PackageRef): void {
  const safeId = SAFE_PACKAGE_ID.test(ref.id)
  const safeBucket = ref.bucket === undefined || SAFE_PACKAGE_ID.test(ref.bucket)

  if (!safeId || !safeBucket) {
    throw new Error(`非法的 Scoop 包标识：${formatPackageRef(ref)}`)
  }
}

export function buildScoopInstallArgs(ref: PackageRef): string[] {
  assertSafePackageRef(ref)
  return ['install', formatPackageRef(ref)]
}

export function buildScoopUninstallArgs(ref: PackageRef): string[] {
  assertSafePackageRef(ref)
  return ['uninstall', formatPackageRef(ref)]
}

export function buildScoopUpdateArgs(ref: PackageRef): string[] {
  assertSafePackageRef(ref)
  return ['update', formatPackageRef(ref)]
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
