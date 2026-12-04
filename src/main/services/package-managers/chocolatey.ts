import {
  type InstalledPackage,
  type PackageRef,
  type ProviderInstalledPackages,
  type ProviderStatus
} from '@shared/package-managers'
import { VERSION_PATTERN } from '@shared/software-settings'
import { findExecutable, runChocolatey, toErrorMessage } from './command'

const SAFE_PACKAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

export interface ChocolateyCommandOptions {
  readonly version?: string | null
  /** 仅对安装/升级生效；作为 --cache-location 参数传入，不写全局配置。 */
  readonly cacheLocation?: string | null
}

export function assertSafeChocolateyRef(ref: PackageRef): void {
  if (!SAFE_PACKAGE_ID.test(ref.id)) {
    throw new Error(`非法的 Chocolatey 包标识：${ref.id}`)
  }
}

function versionArgs(version: string | null | undefined): string[] {
  if (version === undefined || version === null || version === '') {
    return []
  }

  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`非法的 Chocolatey 版本：${version}`)
  }

  return [`--version=${version}`]
}

function cacheLocationArgs(cacheLocation: string | null | undefined): string[] {
  if (cacheLocation === undefined || cacheLocation === null || cacheLocation.trim() === '') {
    return []
  }

  const value = cacheLocation.trim()

  if (value.includes('\0') || value.includes('\r') || value.includes('\n')) {
    throw new Error('非法的 Chocolatey 缓存目录。')
  }

  return [`--cache-location=${value}`]
}

export function buildChocolateyInstallArgs(
  ref: PackageRef,
  options: ChocolateyCommandOptions = {}
): string[] {
  assertSafeChocolateyRef(ref)
  return [
    'install',
    ref.id,
    '--yes',
    '--no-progress',
    ...versionArgs(options.version),
    ...cacheLocationArgs(options.cacheLocation)
  ]
}

export function buildChocolateyUninstallArgs(ref: PackageRef): string[] {
  assertSafeChocolateyRef(ref)
  return ['uninstall', ref.id, '--yes']
}

export function buildChocolateyUpgradeArgs(
  ref: PackageRef,
  options: ChocolateyCommandOptions = {}
): string[] {
  assertSafeChocolateyRef(ref)
  return [
    'upgrade',
    ref.id,
    '--yes',
    '--no-progress',
    ...versionArgs(options.version),
    ...cacheLocationArgs(options.cacheLocation)
  ]
}

export function buildChocolateyInfoArgs(ref: PackageRef): string[] {
  assertSafeChocolateyRef(ref)
  return ['info', ref.id]
}

export function parseChocolateyVersion(raw: string): string | null {
  const match = raw.match(/(\d+\.\d+(?:\.\d+)?)/)

  return match?.[1] ?? null
}

export function parseChocolateyList(raw: string): InstalledPackage[] {
  const packages: InstalledPackage[] = []

  for (const rawLine of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim()

    if (line === '' || line.startsWith('Chocolatey v')) {
      continue
    }

    const separator = line.indexOf('|')
    if (separator <= 0) {
      continue
    }

    const id = line.slice(0, separator).trim()
    const version = line.slice(separator + 1).trim()

    if (id !== '' && version !== '') {
      packages.push({ provider: 'chocolatey', id, version })
    }
  }

  return packages
}

export async function detectChocolatey(): Promise<ProviderStatus> {
  const checkedAt = new Date().toISOString()
  const executablePath = await findExecutable('choco')

  if (executablePath === null) {
    return {
      id: 'chocolatey',
      mode: 'external',
      installed: false,
      version: null,
      executablePath: null,
      error: null,
      checkedAt
    }
  }

  try {
    const output = await runChocolatey(['--version'])

    return {
      id: 'chocolatey',
      mode: 'external',
      installed: true,
      version: parseChocolateyVersion(output),
      executablePath,
      error: null,
      checkedAt
    }
  } catch (error) {
    return {
      id: 'chocolatey',
      mode: 'external',
      installed: true,
      version: null,
      executablePath,
      error: toErrorMessage(error),
      checkedAt
    }
  }
}

export async function listInstalledChocolatey(): Promise<ProviderInstalledPackages> {
  const status = await detectChocolatey()

  if (!status.installed) {
    return {
      provider: 'chocolatey',
      packages: [],
      error: status.error ?? '未安装 Chocolatey。'
    }
  }

  try {
    const output = await runChocolatey(['list', '--local-only', '--limit-output', '--no-color'])

    return {
      provider: 'chocolatey',
      packages: parseChocolateyList(output),
      error: null
    }
  } catch (error) {
    return {
      provider: 'chocolatey',
      packages: [],
      error: toErrorMessage(error)
    }
  }
}
