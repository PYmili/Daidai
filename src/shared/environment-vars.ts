export interface EnvironmentVariable {
  readonly name: string
  readonly value: string
}

export interface EnvironmentSnapshot {
  readonly variables: readonly EnvironmentVariable[]
  readonly pathEntries: readonly string[]
  readonly checkedAt: string
}

export interface SetEnvironmentVariableRequest {
  readonly name: string
  readonly value: string | null
}

export interface PathEntryRequest {
  readonly path: string
}

export const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_()]*$/
export const ENV_NAME_MAX_LENGTH = 255
export const ENV_VALUE_MAX_LENGTH = 32_767

export function isValidEnvironmentName(name: string): boolean {
  return name.length > 0 && name.length <= ENV_NAME_MAX_LENGTH && ENV_NAME_PATTERN.test(name)
}

export function validateEnvironmentValue(value: string): string | null {
  if (value.includes('\0')) {
    return '变量值不能包含空字符。'
  }

  if (value.length > ENV_VALUE_MAX_LENGTH) {
    return `变量值不能超过 ${ENV_VALUE_MAX_LENGTH} 个字符。`
  }

  return null
}

export function isReservedPathName(name: string): boolean {
  return name.toLocaleLowerCase('en-US') === 'path'
}

/**
 * PATH 条目必须是绝对 Windows 路径（盘符或 UNC），且不能包含会破坏 PATH 的分隔符。
 * 只做语法校验；目录是否存在由主进程在写入前检查。
 */
export function validatePathEntry(path: string): string | null {
  const value = path.trim()

  if (value === '') {
    return '目录不能为空。'
  }

  if (value.includes('\0') || value.includes(';') || /[\r\n]/.test(value)) {
    return '目录不能包含分号、换行或空字符。'
  }

  const drive = /^[A-Za-z]:[\\/]/.test(value)
  const unc = /^\\\\[^\\]+\\[^\\]+/.test(value)

  if (!drive && !unc) {
    return '请输入绝对路径，例如 C:\\Tools\\bin 或 \\\\server\\share\\bin。'
  }

  return null
}

export function splitPathEntries(value: string | null): string[] {
  if (value === null || value.trim() === '') {
    return []
  }

  return value
    .split(';')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
}

export function mergePathEntry(entries: readonly string[], entry: string): string[] {
  const normalized = entry.trim()
  const exists = entries.some(
    (current) => current.toLocaleLowerCase('en-US') === normalized.toLocaleLowerCase('en-US')
  )

  return exists ? [...entries] : [...entries, normalized]
}

export function removePathEntry(entries: readonly string[], entry: string): string[] {
  const normalized = entry.trim().toLocaleLowerCase('en-US')

  return entries.filter((current) => current.toLocaleLowerCase('en-US') !== normalized)
}
