import { existsSync, statSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  isReservedPathName,
  isValidEnvironmentName,
  mergePathEntry,
  removePathEntry as removePathEntryFromList,
  splitPathEntries,
  validateEnvironmentValue,
  validatePathEntry,
  type EnvironmentSnapshot,
  type EnvironmentVariable
} from '@shared/environment-vars'
import { CommandExecutionError, runCommand } from './package-managers/command'

const POWERSHELL = 'powershell.exe'
const UTF8_PREAMBLE =
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8; $OutputEncoding = [Text.Encoding]::UTF8;'

function powershell(args: readonly string[], timeoutMs = 10_000): Promise<string> {
  return runCommand(
    POWERSHELL,
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args],
    timeoutMs
  )
}

function base64(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64')
}

function literalExpression(value: string): string {
  return `[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${base64(value)}'))`
}

function decodeScript(name: string, valueExpression: string): string {
  return [
    `$name = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${base64(name)}'))`,
    `$value = ${valueExpression}`,
    "[Environment]::SetEnvironmentVariable($name, $value, 'User')"
  ].join('\n')
}

function describeCommandError(error: unknown): string {
  if (error instanceof CommandExecutionError && error.stderr.trim() !== '') {
    return error.stderr.trim()
  }

  return error instanceof Error ? error.message : String(error)
}

/** 写入失败时不要把 base64 变量值从命令参数带回日志。 */
function describeWriteError(error: unknown): string {
  if (error instanceof CommandExecutionError && error.stderr.trim() !== '') {
    return error.stderr.trim()
  }

  return 'PowerShell 写入失败；请检查用户环境变量权限。'
}

/** E2E 专用：把用户级环境变量重定向到临时 JSON，避免读写真实 HKCU。 */
function e2eEnvFile(): string | null {
  const file = process.env.DAIDAI_E2E_ENV_FILE
  return file !== undefined && file !== '' ? file : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function readFileVariables(file: string): Promise<Record<string, string>> {
  let raw: string
  try {
    raw = await readFile(file, 'utf8')
  } catch {
    return {}
  }

  try {
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))
    if (!isRecord(parsed)) {
      return {}
    }

    const variables: Record<string, string> = {}
    for (const [name, value] of Object.entries(parsed)) {
      if (typeof value === 'string') {
        variables[name] = value
      }
    }
    return variables
  } catch {
    return {}
  }
}

async function writeFileVariables(file: string, variables: Record<string, string>): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const temp = `${file}.daidai.tmp`
  await writeFile(temp, `${JSON.stringify(variables, null, 2)}\n`, 'utf8')
  await rename(temp, file)
}

async function writeUserVariable(name: string, value: string | null): Promise<void> {
  const file = e2eEnvFile()

  if (file !== null) {
    const variables = await readFileVariables(file)

    if (value === null) {
      delete variables[name]
    } else {
      variables[name] = value
    }

    await writeFileVariables(file, variables)
    return
  }

  const valueExpression = value === null ? '$null' : literalExpression(value)

  try {
    await powershell(['-Command', UTF8_PREAMBLE + '\n' + decodeScript(name, valueExpression)])
  } catch (error) {
    throw new Error(`写入环境变量失败：${describeWriteError(error)}`, { cause: error })
  }
}

async function readUserVariables(): Promise<Record<string, string>> {
  const file = e2eEnvFile()
  if (file !== null) {
    return readFileVariables(file)
  }

  try {
    const output = await powershell([
      '-Command',
      UTF8_PREAMBLE +
        "\n$vars = [Environment]::GetEnvironmentVariables('User'); $vars | ConvertTo-Json -Compress"
    ])
    const raw = output.replace(/^\uFEFF/, '').trim()

    if (raw === '' || raw === 'null') {
      return {}
    }

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return {}
    }

    const variables: Record<string, string> = {}

    for (const [name, value] of Object.entries(parsed)) {
      if (typeof value === 'string') {
        variables[name] = value
      }
    }

    return variables
  } catch (error) {
    throw new Error(`读取用户环境变量失败：${describeCommandError(error)}`, { cause: error })
  }
}

export async function getEnvironmentSnapshot(): Promise<EnvironmentSnapshot> {
  const raw = await readUserVariables()
  let pathValue: string | null = null
  const variables: EnvironmentVariable[] = []

  for (const [name, value] of Object.entries(raw)) {
    if (isReservedPathName(name)) {
      pathValue = value
      continue
    }

    variables.push({ name, value })
  }

  variables.sort((a, b) => a.name.localeCompare(b.name, 'en-US'))

  return {
    variables,
    pathEntries: splitPathEntries(pathValue),
    checkedAt: new Date().toISOString()
  }
}

export async function setEnvironmentVariable(name: string, value: string | null): Promise<void> {
  if (!isValidEnvironmentName(name)) {
    throw new Error('环境变量名无效：只能包含字母、数字、下划线或括号，且不能以数字开头。')
  }

  if (isReservedPathName(name)) {
    throw new Error('请通过 PATH 条目管理 PATH，不要直接设置 Path 变量。')
  }

  if (value !== null) {
    const valueError = validateEnvironmentValue(value)
    if (valueError !== null) {
      throw new Error(valueError)
    }
  }

  await writeUserVariable(name, value)
}

export async function deleteEnvironmentVariable(name: string): Promise<void> {
  await setEnvironmentVariable(name, null)
}

export async function addPathEntry(path: string): Promise<EnvironmentSnapshot> {
  const pathError = validatePathEntry(path)
  if (pathError !== null) {
    throw new Error(pathError)
  }

  const normalized = path.trim()
  if (!existsSync(normalized) || !statSync(normalized).isDirectory()) {
    throw new Error(`目录不存在：${normalized}`)
  }

  const snapshot = await getEnvironmentSnapshot()
  const merged = mergePathEntry(snapshot.pathEntries, normalized)
  const value = merged.join(';')

  await writeUserVariable('Path', value)

  return getEnvironmentSnapshot()
}

export async function removePathEntry(path: string): Promise<EnvironmentSnapshot> {
  const snapshot = await getEnvironmentSnapshot()
  const remaining = removePathEntryFromList(snapshot.pathEntries, path)
  const value = remaining.join(';')

  await writeUserVariable('Path', value)

  return getEnvironmentSnapshot()
}
