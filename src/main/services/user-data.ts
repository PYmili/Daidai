import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export type UserDataSource = 'override' | 'portable' | 'default'

export interface UserDataDirInput {
  overrideDir: string | undefined
  portableDir: string | undefined
  defaultDir: string
}

export interface UserDataResolution {
  dir: string
  source: UserDataSource
}

const PORTABLE_DATA_DIR_NAME = 'DaidaiData'

function normalizeDir(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined
  }

  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

/**
 * 解析 userData 目录，优先级：显式覆盖 > 便携 exe 目录 > Electron 默认目录。
 * 纯函数，不访问文件系统；相对路径按当前工作目录 resolve。
 */
export function resolveUserDataDir(input: UserDataDirInput): UserDataResolution {
  const overrideDir = normalizeDir(input.overrideDir)
  if (overrideDir !== undefined) {
    return { dir: resolve(overrideDir), source: 'override' }
  }

  const portableDir = normalizeDir(input.portableDir)
  if (portableDir !== undefined) {
    return { dir: resolve(join(portableDir, PORTABLE_DATA_DIR_NAME)), source: 'portable' }
  }

  return { dir: resolve(input.defaultDir), source: 'default' }
}

/**
 * 创建目录并写入一个临时探针文件，成功后删除探针。
 * 用于识别只读介质/受保护目录（如 Program Files 下的便携版）；失败返回 false。
 */
export function ensureWritableDirectory(dir: string): boolean {
  const target = resolve(dir)
  const probe = join(target, `.daidai-write-probe-${process.pid}-${Date.now()}`)

  try {
    mkdirSync(target, { recursive: true })
    writeFileSync(probe, '')
    return true
  } catch {
    return false
  } finally {
    try {
      rmSync(probe, { force: true })
    } catch {
      // 清理失败不影响可写性判断；探针会在下次启动时被覆盖。
    }
  }
}
