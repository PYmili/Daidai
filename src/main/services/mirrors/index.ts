import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import {
  MIRROR_TARGETS,
  activeOptionId,
  findMirrorOption,
  findMirrorTarget,
  type MirrorActionResult,
  type MirrorTargetId,
  type MirrorTargetState
} from '@shared/mirrors'
import { findExecutable, runCommand, toErrorMessage } from '../package-managers/command'
import {
  hasForeignCargoSource,
  readCargoMirror,
  readGoProxy,
  readNpmRegistry,
  readPipIndexUrl,
  setCargoMirror,
  setGoProxy,
  setNpmRegistry,
  setPipIndexUrl
} from './transform'

function appDataPath(): string {
  return process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming')
}

export function getMirrorConfigPath(targetId: MirrorTargetId): string {
  switch (targetId) {
    case 'node':
      return join(homedir(), '.npmrc')
    case 'pip':
      return join(appDataPath(), 'pip', 'pip.ini')
    case 'cargo':
      return join(homedir(), '.cargo', 'config.toml')
    case 'go':
      return join(appDataPath(), 'go', 'env')
  }
}

async function readOptional(path: string): Promise<string | null> {
  if (!existsSync(path)) {
    return null
  }

  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

async function backupFile(
  userDataPath: string,
  targetId: MirrorTargetId,
  path: string
): Promise<string | null> {
  if (!existsSync(path)) {
    return null
  }

  const backupDir = join(userDataPath, 'backups')
  await mkdir(backupDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = join(backupDir, `${targetId}-${stamp}-${basename(path)}`)
  await copyFile(path, backupPath)

  return backupPath
}

async function writeAtomic(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const tempPath = `${path}.daidai.tmp`
  await writeFile(tempPath, content, 'utf8')
  await rename(tempPath, path)
}

async function resolveGoEnvPath(): Promise<{ path: string; executable: string | null }> {
  const executable = await findExecutable('go')

  if (executable !== null) {
    try {
      const output = await runCommand(executable, ['env', 'GOENV'], 5_000)
      const path = output.trim()
      if (path !== '') {
        return { path, executable }
      }
    } catch {
      // 回退到默认路径。
    }
  }

  return { path: getMirrorConfigPath('go'), executable }
}

async function readGoCurrentValue(path: string, executable: string | null): Promise<string | null> {
  if (executable !== null) {
    try {
      const output = await runCommand(executable, ['env', 'GOPROXY'], 5_000)
      const value = output.trim()
      if (value !== '') {
        return value
      }
    } catch {
      // 回退到 env 文件。
    }
  }

  return readGoProxy(await readOptional(path))
}

export async function listMirrorStates(): Promise<MirrorTargetState[]> {
  const states: MirrorTargetState[] = []

  for (const target of MIRROR_TARGETS) {
    let configPath = getMirrorConfigPath(target.id)
    let raw = await readOptional(configPath)
    let currentValue: string | null = null
    let error: string | null = null

    switch (target.id) {
      case 'node':
        currentValue =
          readNpmRegistry(raw) ??
          target.options.find((option) => option.id === target.officialOptionId)?.value ??
          null
        break
      case 'pip':
        currentValue =
          readPipIndexUrl(raw) ??
          target.options.find((option) => option.id === target.officialOptionId)?.value ??
          null
        break
      case 'cargo':
        if (hasForeignCargoSource(raw)) {
          error = '检测到 Daidai 管理块之外的自定义 Cargo source；不会覆盖。'
        }
        currentValue =
          readCargoMirror(raw) ??
          target.options.find((option) => option.id === target.officialOptionId)?.value ??
          null
        break
      case 'go': {
        const go = await resolveGoEnvPath()
        configPath = go.path
        raw = await readOptional(configPath)
        currentValue =
          (await readGoCurrentValue(configPath, go.executable)) ??
          target.options.find((option) => option.id === target.officialOptionId)?.value ??
          null
        break
      }
    }

    states.push({
      target,
      configPath,
      configExists: raw !== null,
      currentValue,
      activeOptionId: activeOptionId(target, currentValue),
      error
    })
  }

  return states
}

async function applyNode(path: string, value: string): Promise<void> {
  await writeAtomic(path, setNpmRegistry(await readOptional(path), value))
}

async function applyPip(path: string, value: string): Promise<void> {
  await writeAtomic(path, setPipIndexUrl(await readOptional(path), value))
}

async function applyCargo(path: string, value: string): Promise<void> {
  const raw = await readOptional(path)

  if (value === '' && hasForeignCargoSource(raw)) {
    throw new Error('检测到自定义 Cargo source；无法确认官方源，未修改配置。')
  }

  await writeAtomic(path, setCargoMirror(raw, value))
}

async function applyGo(
  userDataPath: string,
  targetId: MirrorTargetId,
  value: string
): Promise<{ configPath: string; backupPath: string | null }> {
  const { path, executable } = await resolveGoEnvPath()
  const backupPath = await backupFile(userDataPath, targetId, path)

  if (executable !== null) {
    try {
      await runCommand(executable, ['env', '-w', `GOPROXY=${value}`], 10_000)
      return { configPath: path, backupPath }
    } catch {
      // go env -w 失败时回退到直接写 env 文件。
    }
  }

  await writeAtomic(path, setGoProxy(await readOptional(path), value))

  return { configPath: path, backupPath }
}

export async function applyMirror(
  userDataPath: string,
  targetId: MirrorTargetId,
  optionId: string
): Promise<MirrorActionResult> {
  const target = findMirrorTarget(targetId)
  const option = findMirrorOption(target, optionId)

  if (option === undefined) {
    throw new Error(`未知的镜像选项：${optionId}`)
  }

  const configPath = getMirrorConfigPath(targetId)

  if (targetId === 'go') {
    const result = await applyGo(userDataPath, targetId, option.value)
    return {
      targetId,
      optionId,
      configPath: result.configPath,
      backupPath: result.backupPath,
      message:
        option.id === target.officialOptionId
          ? `已恢复 ${target.label} 官方源`
          : `已将 ${target.label} 切换为 ${option.label}`
    }
  }

  const backupPath = await backupFile(userDataPath, targetId, configPath)

  try {
    switch (targetId) {
      case 'node':
        await applyNode(configPath, option.value)
        break
      case 'pip':
        await applyPip(configPath, option.value)
        break
      case 'cargo':
        await applyCargo(configPath, option.value)
        break
    }
  } catch (error) {
    throw new Error(toErrorMessage(error), { cause: error })
  }

  return {
    targetId,
    optionId,
    configPath,
    backupPath,
    message:
      option.id === target.officialOptionId
        ? `已恢复 ${target.label} 官方源`
        : `已将 ${target.label} 切换为 ${option.label}`
  }
}

export async function resetMirror(
  userDataPath: string,
  targetId: MirrorTargetId
): Promise<MirrorActionResult> {
  const target = findMirrorTarget(targetId)
  return applyMirror(userDataPath, targetId, target.officialOptionId)
}
