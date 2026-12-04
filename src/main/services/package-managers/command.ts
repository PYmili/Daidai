import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { currentStoragePathPreferences, currentStoragePaths } from './storage-paths'

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_POWERSHELL_TIMEOUT_MS = 20_000
const MAX_BUFFER = 4 * 1024 * 1024
const POWERSHELL = 'powershell.exe'
const POWERSHELL_UTF8_PREAMBLE =
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8; $OutputEncoding = [Text.Encoding]::UTF8; '

export class CommandExecutionError extends Error {
  readonly code: string | number | null
  readonly stderr: string

  constructor(message: string, code: string | number | null, stderr: string) {
    super(message)
    this.name = 'CommandExecutionError'
    this.code = code
    this.stderr = stderr
  }
}

export interface CommandResult {
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return String(error)
}

export function runCommand(
  file: string,
  args: readonly string[],
  timeoutMs = DEFAULT_TIMEOUT_MS,
  env?: NodeJS.ProcessEnv
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      [...args],
      {
        encoding: 'utf8',
        maxBuffer: MAX_BUFFER,
        timeout: timeoutMs,
        windowsHide: true,
        ...(env === undefined ? {} : { env })
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(
            new CommandExecutionError(
              `命令执行失败：${file} ${args.join(' ')}`,
              error.code ?? null,
              String(stderr)
            )
          )
          return
        }

        resolve(String(stdout))
      }
    )
  })
}

/** 与 runCommand 相同，但不因非零退出码 reject；调用方自行判断 code。 */
export function runCommandDetailed(
  file: string,
  args: readonly string[],
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<CommandResult> {
  return new Promise((resolve) => {
    execFile(
      file,
      [...args],
      {
        encoding: 'utf8',
        maxBuffer: MAX_BUFFER,
        timeout: timeoutMs,
        windowsHide: true
      },
      (error, stdout, stderr) => {
        const code = error === null ? 0 : typeof error.code === 'number' ? error.code : null

        resolve({
          code,
          stdout: String(stdout),
          stderr: String(stderr)
        })
      }
    )
  })
}

export interface StreamingResult extends CommandResult {
  readonly truncated: boolean
}

/**
 * 逐行输出命令结果；用于 Scoop 安装等可能运行较久的用户级操作。
 * 不接受 AbortSignal：取消只在当前项目结束后生效，避免留下半安装状态。
 */
export function runCommandStreaming(
  file: string,
  args: readonly string[],
  options: {
    readonly timeoutMs?: number
    readonly onLine?: (line: string) => void
    readonly onStderr?: (line: string) => void
    readonly env?: NodeJS.ProcessEnv
  } = {}
): Promise<StreamingResult> {
  const timeoutMs = options.timeoutMs ?? 30 * 60_000

  return new Promise((resolve, reject) => {
    const child = spawn(file, [...args], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      ...(options.env === undefined ? {} : { env: options.env })
    })

    let stdout = ''
    let stderr = ''
    let stdoutBuffer = ''
    let stderrBuffer = ''
    let truncated = false
    let settled = false

    const timer = setTimeout(() => {
      if (!settled) {
        child.kill()
      }
    }, timeoutMs)

    function append(
      target: 'stdout' | 'stderr',
      chunk: Buffer,
      onLine: ((line: string) => void) | undefined
    ): void {
      const text = chunk.toString('utf8')
      let buffer = target === 'stdout' ? stdoutBuffer : stderrBuffer
      buffer += text

      const lines = buffer.split(/\r?\n/)
      const rest = lines.pop() ?? ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (trimmed !== '' && onLine !== undefined) {
          onLine(trimmed)
        }
      }

      if (target === 'stdout') {
        stdoutBuffer = rest
        if (stdout.length < 1024 * 1024) {
          stdout += text
        } else {
          truncated = true
        }
      } else {
        stderrBuffer = rest
        if (stderr.length < 1024 * 1024) {
          stderr += text
        } else {
          truncated = true
        }
      }
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      append('stdout', chunk, options.onLine)
    })

    child.stderr?.on('data', (chunk: Buffer) => {
      append('stderr', chunk, options.onStderr)
    })

    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(error)
    })

    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)

      if (stdoutBuffer.trim() !== '' && options.onLine !== undefined) {
        options.onLine(stdoutBuffer.trim())
      }
      if (stderrBuffer.trim() !== '' && options.onStderr !== undefined) {
        options.onStderr(stderrBuffer.trim())
      }

      resolve({ code, stdout, stderr, truncated })
    })
  })
}

/**
 * 子进程显式使用已解析的 Scoop 根目录，避免 PATH 指向旧安装。
 * SCOOP_CACHE 只在用户设置了缓存偏好时注入，作为运行时覆盖而非持久配置。
 */
export function scoopProcessEnv(): NodeJS.ProcessEnv {
  const paths = currentStoragePaths()
  const preferences = currentStoragePathPreferences()
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    SCOOP: paths.scoopRoot,
    SCOOP_GLOBAL: paths.scoopGlobalRoot
  }

  if (preferences.scoopCachePath !== null) {
    env.SCOOP_CACHE = paths.scoopCachePath
  }

  return env
}

export function chocolateyProcessEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ChocolateyInstall: currentStoragePaths().chocolateyRoot
  }
}

/**
 * Scoop 通过 .cmd shim 暴露，Node 的 execFile 不能直接执行 .cmd，
 * 因此使用固定的 cmd.exe 包装；调用方必须先校验包标识。
 */
export function runScoop(args: readonly string[], timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string> {
  return runCommand('cmd.exe', ['/d', '/s', '/c', 'scoop', ...args], timeoutMs, scoopProcessEnv())
}

export function runScoopStreaming(
  args: readonly string[],
  options: {
    readonly timeoutMs?: number
    readonly onLine?: (line: string) => void
    readonly onStderr?: (line: string) => void
  }
): Promise<StreamingResult> {
  return runCommandStreaming('cmd.exe', ['/d', '/s', '/c', 'scoop', ...args], {
    ...options,
    env: scoopProcessEnv()
  })
}

export function runChocolatey(
  args: readonly string[],
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<string> {
  return runCommand('choco', args, timeoutMs, chocolateyProcessEnv())
}

export function runPowerShellFile(
  file: string,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<CommandResult> {
  return runCommandDetailed(
    POWERSHELL,
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file],
    timeoutMs
  )
}

/**
 * 执行主进程固定脚本（不接受渲染器输入）。
 * 使用 UTF-16LE Base64 的 `-EncodedCommand`，避免多行脚本与引号被截断。
 */
export function runPowerShellCommand(
  script: string,
  timeoutMs = DEFAULT_POWERSHELL_TIMEOUT_MS
): Promise<string> {
  const encoded = Buffer.from(`${POWERSHELL_UTF8_PREAMBLE}${script}`, 'utf16le').toString('base64')

  return runCommand(
    POWERSHELL,
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    timeoutMs
  )
}

/**
 * 重新读取持久化的用户/系统 PATH，合并到当前进程 PATH。
 * 安装 Scoop/Chocolatey 后，当前进程不会自动获得新 PATH。
 */
export async function refreshProcessPath(): Promise<void> {
  try {
    const output = await runCommand(
      POWERSHELL,
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $OutputEncoding = [Text.Encoding]::UTF8; [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"
      ],
      10_000
    )

    const persistent = output
      .split(';')
      .map((entry) => entry.trim())
      .filter((entry) => entry !== '')

    const current = (process.env.PATH ?? '')
      .split(';')
      .map((entry) => entry.trim())
      .filter((entry) => entry !== '')

    const paths = currentStoragePaths()
    const extra = [
      join(paths.scoopRoot, 'shims'),
      join(paths.scoopGlobalRoot, 'shims'),
      join(paths.chocolateyRoot, 'bin')
    ].filter((entry) => entry !== '')

    const seen = new Set<string>()
    const merged: string[] = []

    for (const entry of [...current, ...persistent, ...extra]) {
      const key = entry.toLocaleLowerCase('en-US')
      if (!seen.has(key)) {
        seen.add(key)
        merged.push(entry)
      }
    }

    process.env.PATH = merged.join(';')
  } catch {
    // PATH 刷新失败不应让检测/安装直接崩溃；后续命令会给出真实错误。
  }
}

function knownExecutablePaths(name: string): string[] {
  const paths = currentStoragePaths()

  if (name === 'scoop') {
    return [
      join(paths.scoopRoot, 'shims', 'scoop.cmd'),
      join(paths.scoopRoot, 'shims', 'scoop.ps1')
    ]
  }

  if (name === 'choco') {
    return [join(paths.chocolateyRoot, 'bin', 'choco.exe')]
  }

  return [
    join(paths.scoopRoot, 'shims', `${name}.exe`),
    join(paths.scoopRoot, 'shims', `${name}.cmd`),
    join(paths.chocolateyRoot, 'bin', `${name}.exe`)
  ]
}

export interface ExecutableMatch {
  readonly path: string
  readonly source: 'executable' | 'known-path'
}

export async function locateExecutable(name: string): Promise<ExecutableMatch | null> {
  try {
    const output = await runCommand('where.exe', [name], 5_000)
    const firstLine = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0)

    if (firstLine !== undefined) {
      return { path: firstLine, source: 'executable' }
    }
  } catch {
    // 继续检查已知安装目录。
  }

  for (const candidate of knownExecutablePaths(name)) {
    if (candidate !== '' && existsSync(candidate)) {
      return { path: candidate, source: 'known-path' }
    }
  }

  return null
}

export async function findExecutable(name: string): Promise<string | null> {
  const match = await locateExecutable(name)
  return match === null ? null : match.path
}
