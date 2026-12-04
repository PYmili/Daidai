import type { InstallPhase, InstallProgressEvent } from '@shared/install-job'
import type { AutoProviderId, ProviderStatus } from '@shared/package-managers'
import type { StoragePathPreferences } from '@shared/storage-paths'
import { currentStoragePathPreferences } from './package-managers/storage-paths'
import { detectChocolatey } from './package-managers/chocolatey'
import { refreshProcessPath } from './package-managers/command'
import { detectScoop } from './package-managers/scoop'
import { setEnvironmentVariable } from './env'
import { runPowerShellScript, type ScriptRunResult } from './elevation'

const SCOOP_URL = 'https://get.scoop.sh'
const CHOCOLATEY_URL = 'https://community.chocolatey.org/install.ps1'

function psLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

export interface BootstrapResult {
  readonly provider: AutoProviderId
  readonly script: ScriptRunResult
  readonly status: ProviderStatus | null
}

export type BootstrapProgress = (phase: InstallPhase, message: string) => void

function scoopScript(preferences: StoragePathPreferences): string {
  const envLines: string[] = []

  if (preferences.scoopRoot !== null) {
    envLines.push(`$env:SCOOP = ${psLiteral(preferences.scoopRoot)}`)
  }

  if (preferences.scoopGlobalRoot !== null) {
    envLines.push(`$env:SCOOP_GLOBAL = ${psLiteral(preferences.scoopGlobalRoot)}`)
  }

  if (preferences.scoopCachePath !== null) {
    envLines.push(`$env:SCOOP_CACHE = ${psLiteral(preferences.scoopCachePath)}`)
  }

  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072',
    ...envLines,
    `irm ${SCOOP_URL} | iex`,
    "$scoopRoot = if ($env:SCOOP) { $env:SCOOP } else { Join-Path $env:USERPROFILE 'scoop' }",
    "$scoopCmd = Join-Path $scoopRoot 'shims\\scoop.cmd'",
    "if (-not (Test-Path -LiteralPath $scoopCmd)) { throw 'Scoop 安装后仍未找到 scoop.cmd。' }"
  ].join('\n')
}

function chocolateyScript(preferences: StoragePathPreferences): string {
  const envLines: string[] = []
  const persistLines: string[] = []

  if (preferences.chocolateyRoot !== null) {
    envLines.push(`$env:ChocolateyInstall = ${psLiteral(preferences.chocolateyRoot)}`)
    // 已有提权脚本内写 Machine 变量，不新增 UAC。
    persistLines.push(
      "[Environment]::SetEnvironmentVariable('ChocolateyInstall', $env:ChocolateyInstall, 'Machine')"
    )
  }

  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072',
    ...envLines,
    `iex ((New-Object System.Net.WebClient).DownloadString('${CHOCOLATEY_URL}'))`,
    "$chocoRoot = if ($env:ChocolateyInstall) { $env:ChocolateyInstall } else { 'C:\\ProgramData\\chocolatey' }",
    "$chocoPath = Join-Path $chocoRoot 'bin\\choco.exe'",
    "if (-not (Test-Path -LiteralPath $chocoPath)) { throw 'Chocolatey 安装后仍未找到 choco.exe。' }",
    ...persistLines
  ].join('\n')
}

/**
 * Scoop 底座安装是用户级，只能在成功后写用户变量；
 * SCOOP_GLOBAL 的 Machine 变量需要提权，不能为它新增 UAC，交由安装命令注入。
 */
async function persistStorageEnvironment(
  provider: AutoProviderId,
  preferences: StoragePathPreferences,
  status: ProviderStatus
): Promise<ProviderStatus> {
  if (provider !== 'scoop' || !status.installed || preferences.scoopRoot === null) {
    return status
  }

  try {
    await setEnvironmentVariable('SCOOP', preferences.scoopRoot)
    return status
  } catch (error) {
    return {
      ...status,
      error: `Scoop 已安装，但 SCOOP 用户变量写入失败：${
        error instanceof Error ? error.message : String(error)
      }`
    }
  }
}

export async function bootstrapProvider(
  provider: AutoProviderId,
  progress: BootstrapProgress
): Promise<BootstrapResult> {
  const label = provider === 'scoop' ? 'Scoop' : 'Chocolatey'
  const elevated = provider === 'chocolatey'
  const preferences = currentStoragePathPreferences()

  progress(
    'preparing',
    elevated ? '准备 Chocolatey 官方安装脚本（需要 UAC）' : '准备 Scoop 官方安装脚本'
  )
  if (elevated) {
    progress('elevating', '等待 UAC 授权')
  }
  progress('running', `正在安装 ${label}`)

  const script = await runPowerShellScript(
    `bootstrap-${provider}`,
    provider === 'scoop' ? scoopScript(preferences) : chocolateyScript(preferences),
    { elevate: elevated }
  )

  if (!script.ok) {
    progress(script.cancelled ? 'cancelled' : 'failed', script.error ?? `${label} 安装失败。`)
    return { provider, script, status: null }
  }

  progress('verifying', '刷新 PATH 并重新检测底座')
  await refreshProcessPath()

  const detected = provider === 'scoop' ? await detectScoop() : await detectChocolatey()
  const status = await persistStorageEnvironment(provider, preferences, detected)
  progress(
    status.installed ? 'done' : 'failed',
    status.installed ? (status.error ?? `${label} 已安装`) : `${label} 检测失败`
  )

  return { provider, script, status }
}

export function bootstrapProgressEvent(
  jobId: string,
  provider: AutoProviderId,
  phase: InstallPhase,
  message: string
): InstallProgressEvent {
  return {
    jobId,
    action: 'bootstrap',
    itemId: `bootstrap:${provider}`,
    itemName: provider === 'scoop' ? 'Scoop' : 'Chocolatey',
    phase,
    message,
    index: 1,
    total: 1
  }
}
