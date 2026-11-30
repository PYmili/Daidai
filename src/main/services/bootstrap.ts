import type { InstallPhase, InstallProgressEvent } from '@shared/install-job'
import type { AutoProviderId, ProviderStatus } from '@shared/package-managers'
import { detectChocolatey } from './package-managers/chocolatey'
import { refreshProcessPath } from './package-managers/command'
import { detectScoop } from './package-managers/scoop'
import { runPowerShellScript, type ScriptRunResult } from './elevation'

const SCOOP_URL = 'https://get.scoop.sh'
const CHOCOLATEY_URL = 'https://community.chocolatey.org/install.ps1'

export interface BootstrapResult {
  readonly provider: AutoProviderId
  readonly script: ScriptRunResult
  readonly status: ProviderStatus | null
}

export type BootstrapProgress = (phase: InstallPhase, message: string) => void

function scoopScript(): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072',
    `irm ${SCOOP_URL} | iex`,
    "$scoopRoot = if ($env:SCOOP) { $env:SCOOP } else { Join-Path $env:USERPROFILE 'scoop' }",
    "$scoopCmd = Join-Path $scoopRoot 'shims\\scoop.cmd'",
    "if (-not (Test-Path -LiteralPath $scoopCmd)) { throw 'Scoop 安装后仍未找到 scoop.cmd。' }"
  ].join('\n')
}

function chocolateyScript(): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072',
    `iex ((New-Object System.Net.WebClient).DownloadString('${CHOCOLATEY_URL}'))`,
    "$chocoRoot = if ($env:ChocolateyInstall) { $env:ChocolateyInstall } else { 'C:\\ProgramData\\chocolatey' }",
    "$chocoPath = Join-Path $chocoRoot 'bin\\choco.exe'",
    "if (-not (Test-Path -LiteralPath $chocoPath)) { throw 'Chocolatey 安装后仍未找到 choco.exe。' }"
  ].join('\n')
}

export async function bootstrapProvider(
  provider: AutoProviderId,
  progress: BootstrapProgress
): Promise<BootstrapResult> {
  const label = provider === 'scoop' ? 'Scoop' : 'Chocolatey'
  const elevated = provider === 'chocolatey'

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
    provider === 'scoop' ? scoopScript() : chocolateyScript(),
    { elevate: elevated }
  )

  if (!script.ok) {
    progress(script.cancelled ? 'cancelled' : 'failed', script.error ?? `${label} 安装失败。`)
    return { provider, script, status: null }
  }

  progress('verifying', '刷新 PATH 并重新检测底座')
  await refreshProcessPath()

  const status = provider === 'scoop' ? await detectScoop() : await detectChocolatey()
  progress(
    status.installed ? 'done' : 'failed',
    status.installed ? `${label} 已安装` : `${label} 检测失败`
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
