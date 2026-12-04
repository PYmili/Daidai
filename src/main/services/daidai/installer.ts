import type { DaidaiManifest } from '@shared/daidai-manifest'
import { runPowerShellScript, type ScriptRunResult } from '../elevation'

export const INSTALLER_TIMEOUT_MS = 30 * 60_000

const UAC_CANCELLED_EXIT_CODE = 1223
const SUCCESS_EXIT_CODES = new Set([0, 3010])

function psLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

/** Start-Process -ArgumentList 会把数组用空格拼接；含空格的参数必须显式加引号。 */
function quoteWindowsArgument(value: string): string {
  if (value === '' || !/[\s"]/u.test(value)) {
    return value
  }

  return `"${value.replace(/"/g, '\\"')}"`
}

function psArgumentList(values: readonly string[]): string {
  return psLiteral(values.map(quoteWindowsArgument).join(' '))
}

export type InstallerScriptRunner = (
  name: string,
  body: string,
  options: { readonly elevate?: boolean; readonly timeoutMs?: number }
) => Promise<ScriptRunResult>

export interface InstallerRunOptions {
  readonly runner?: InstallerScriptRunner
  readonly timeoutMs?: number
}

export interface InstallerRunResult {
  readonly ok: boolean
  readonly cancelled: boolean
  readonly exitCode: number | null
  readonly message: string
  readonly output: string
}

function signatureCheckLines(manifest: DaidaiManifest, installerPath: string): string[] {
  const publisher = manifest.signaturePublisher

  if (publisher === undefined) {
    return []
  }

  return [
    `$signature = Get-AuthenticodeSignature -LiteralPath ${psLiteral(installerPath)}`,
    `if ($signature.Status -ne 'Valid') { throw "安装器 Authenticode 校验失败：$($signature.Status)" }`,
    `if ($signature.SignerCertificate.Subject.IndexOf(${psLiteral(
      publisher
    )}, [StringComparison]::OrdinalIgnoreCase) -lt 0) { throw '安装器发布者与清单不匹配。' }`
  ]
}

/**
 * 构造安装器执行脚本。只使用清单中的参数数组；路径与参数都做单引号转义。
 * 退出码通过 `exit $process.ExitCode` 透传给 UAC 包装/调用方。
 */
export function buildInstallerScript(manifest: DaidaiManifest, installerPath: string): string {
  if (manifest.strategy !== 'installer') {
    throw new Error('只有 installer 清单可以运行安装器。')
  }

  const silentArgs = manifest.silentArgs

  if (silentArgs === undefined || silentArgs.length === 0) {
    throw new Error('installer 清单缺少 silentArgs。')
  }

  const lines = [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    ...signatureCheckLines(manifest, installerPath)
  ]

  if (manifest.installerType === 'msi') {
    const argumentsList = ['/i', installerPath, ...silentArgs]
    lines.push(
      `$process = Start-Process -FilePath 'msiexec.exe' -ArgumentList ${psArgumentList(
        argumentsList
      )} -Wait -PassThru`
    )
  } else {
    lines.push(
      `$process = Start-Process -FilePath ${psLiteral(
        installerPath
      )} -ArgumentList ${psArgumentList(silentArgs)} -Wait -PassThru`
    )
  }

  lines.push('exit $process.ExitCode')

  return lines.join('\n')
}

function cancelledResult(exitCode: number | null, output: string): InstallerRunResult {
  return {
    ok: false,
    cancelled: true,
    exitCode,
    message: 'UAC 授权已取消，未执行安装。',
    output
  }
}

/** 退出码 0/3010 视为成功，1223 视为 UAC 取消，其余非零失败。 */
export async function runDaidaiInstaller(
  manifest: DaidaiManifest,
  installerPath: string,
  options: InstallerRunOptions = {}
): Promise<InstallerRunResult> {
  const runner = options.runner ?? runPowerShellScript
  const result = await runner(
    `daidai-installer-${manifest.id}`,
    buildInstallerScript(manifest, installerPath),
    {
      elevate: manifest.scope === 'machine',
      timeoutMs: options.timeoutMs ?? INSTALLER_TIMEOUT_MS
    }
  )

  if (result.cancelled || result.exitCode === UAC_CANCELLED_EXIT_CODE) {
    return cancelledResult(result.exitCode, result.output)
  }

  if (result.exitCode !== null && SUCCESS_EXIT_CODES.has(result.exitCode)) {
    return {
      ok: true,
      cancelled: false,
      exitCode: result.exitCode,
      message: result.exitCode === 3010 ? '安装完成，需要重启 Windows 才能生效。' : '安装完成。',
      output: result.output
    }
  }

  if (result.ok && result.exitCode === null) {
    return {
      ok: true,
      cancelled: false,
      exitCode: null,
      message: '安装完成。',
      output: result.output
    }
  }

  return {
    ok: false,
    cancelled: false,
    exitCode: result.exitCode,
    message:
      result.error ??
      `安装器退出码 ${result.exitCode === null ? '未知' : String(result.exitCode)}。`,
    output: result.output
  }
}
