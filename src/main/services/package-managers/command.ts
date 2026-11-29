import { execFile } from 'node:child_process'

const DEFAULT_TIMEOUT_MS = 15_000
const MAX_BUFFER = 4 * 1024 * 1024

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

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return String(error)
}

export function runCommand(
  file: string,
  args: readonly string[],
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<string> {
  return new Promise((resolve, reject) => {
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

/**
 * Scoop 通过 .cmd shim 暴露，Node 的 execFile 不能直接执行 .cmd，
 * 因此使用固定的 cmd.exe 包装；调用方必须先校验包标识。
 */
export function runScoop(args: readonly string[]): Promise<string> {
  return runCommand('cmd.exe', ['/d', '/s', '/c', 'scoop', ...args])
}

export async function findExecutable(name: string): Promise<string | null> {
  try {
    const output = await runCommand('where.exe', [name], 5_000)
    const firstLine = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0)

    return firstLine ?? null
  } catch {
    return null
  }
}
