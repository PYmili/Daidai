import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runPowerShellFile, toErrorMessage } from './package-managers/command'

const DEFAULT_TIMEOUT_MS = 30 * 60_000
const UAC_CANCELLED_CODE = 1223

export interface ScriptRunResult {
  readonly ok: boolean
  readonly cancelled: boolean
  readonly exitCode: number | null
  readonly output: string
  readonly error: string | null
}

interface ScriptResultFile {
  readonly ok?: unknown
  readonly error?: unknown
}

function psLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function buildInnerScript(logPath: string, resultPath: string, body: string): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '$transcriptStarted = $false',
    `try { Start-Transcript -Path ${psLiteral(logPath)} -Force | Out-Null; $transcriptStarted = $true } catch {}`,
    'try {',
    body,
    `  @{ ok = $true } | ConvertTo-Json -Compress | Set-Content -LiteralPath ${psLiteral(resultPath)} -Encoding utf8`,
    '} catch {',
    '  $message = $_.Exception.Message',
    `  @{ ok = $false; error = $message } | ConvertTo-Json -Compress | Set-Content -LiteralPath ${psLiteral(resultPath)} -Encoding utf8`,
    '  throw',
    '} finally {',
    '  if ($transcriptStarted) { try { Stop-Transcript | Out-Null } catch {} }',
    '}'
  ].join('\n')
}

function buildOuterScript(innerPath: string): string {
  // PowerShell 会把 -ArgumentList 数组用空格拼接且不自动加引号；路径含空格时必须显式引用。
  const argumentList = `-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${innerPath}"`

  return [
    "$ErrorActionPreference = 'Stop'",
    'try {',
    `  $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList ${psLiteral(
      argumentList
    )}`,
    '  exit $p.ExitCode',
    '} catch {',
    '  $code = $_.Exception.NativeErrorCode',
    '  if ($null -eq $code -and $null -ne $_.Exception.InnerException) { $code = $_.Exception.InnerException.NativeErrorCode }',
    `  if ($code -eq ${UAC_CANCELLED_CODE}) { exit ${UAC_CANCELLED_CODE} }`,
    '  [Console]::Error.WriteLine($_.Exception.Message)',
    '  exit 1',
    '}'
  ].join('\n')
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

export function parseScriptResult(raw: string | null): ScriptResultFile | null {
  if (raw === null || raw.trim() === '') {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))
    return typeof parsed === 'object' && parsed !== null ? (parsed as ScriptResultFile) : null
  } catch {
    return null
  }
}

function isCancelled(exitCode: number | null, output: string): boolean {
  if (exitCode === UAC_CANCELLED_CODE) {
    return true
  }

  const normalized = output.toLocaleLowerCase('en-US')
  return (
    normalized.includes('canceled by the user') ||
    normalized.includes('cancelled by the user') ||
    output.includes('操作已被用户取消') ||
    output.includes('用户取消了操作')
  )
}

/**
 * 运行 PowerShell 脚本；可选择通过 UAC 提权。
 *
 * 提权脚本由主进程固定模板生成，只接受来自目录白名单的包标识与版本。
 * 输出写入临时 transcript，结束后读取并清理；不把用户输入拼进命令字符串。
 */
export async function runPowerShellScript(
  name: string,
  body: string,
  options: { readonly elevate?: boolean; readonly timeoutMs?: number } = {}
): Promise<ScriptRunResult> {
  const dir = await mkdtemp(join(tmpdir(), 'daidai-script-'))
  const safeName = name.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 40) || 'script'
  const innerPath = join(dir, `${safeName}.ps1`)
  const outerPath = join(dir, `${safeName}-elevated.ps1`)
  const logPath = join(dir, `${safeName}.log`)
  const resultPath = join(dir, `${safeName}.json`)

  try {
    await writeFile(innerPath, buildInnerScript(logPath, resultPath, body), 'utf8')
    await writeFile(outerPath, buildOuterScript(innerPath), 'utf8')

    const elevated = options.elevate === true
    const command = await runPowerShellFile(
      elevated ? outerPath : innerPath,
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    )

    const transcript = (await readOptional(logPath)) ?? ''
    const parsed = parseScriptResult(await readOptional(resultPath))
    const resultError =
      typeof parsed?.error === 'string' && parsed.error !== '' ? parsed.error : null
    const combinedOutput = [transcript, command.stdout, command.stderr].filter(Boolean).join('\n')
    const cancelled = elevated && isCancelled(command.code, combinedOutput)

    if (cancelled) {
      return {
        ok: false,
        cancelled: true,
        exitCode: command.code,
        output: combinedOutput,
        error: 'UAC 授权已取消，未执行任何写入。'
      }
    }

    if (command.code === null) {
      return {
        ok: false,
        cancelled: false,
        exitCode: null,
        output: combinedOutput,
        error: '命令执行超时或未能返回退出码。'
      }
    }

    if (command.code !== 0 || parsed?.ok === false) {
      return {
        ok: false,
        cancelled: false,
        exitCode: command.code,
        output: combinedOutput,
        error:
          resultError ?? (command.stderr.trim() !== '' ? command.stderr.trim() : '脚本执行失败。')
      }
    }

    return {
      ok: true,
      cancelled: false,
      exitCode: 0,
      output: combinedOutput,
      error: null
    }
  } catch (error) {
    return {
      ok: false,
      cancelled: false,
      exitCode: null,
      output: '',
      error: toErrorMessage(error)
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
