import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { App } from 'electron'
import {
  daidaiManifestSummary,
  validateDaidaiManifest,
  type DaidaiManifest,
  type DaidaiManifestSummary
} from '@shared/daidai-manifest'

const MANIFEST_DIRECTORY_NAME = 'daidai-manifests'
const ASAR_UNPACKED_DIRECTORY = 'app.asar.unpacked'

export interface ManifestDirectoryLoad {
  readonly manifests: readonly DaidaiManifest[]
  readonly warnings: readonly string[]
}

export interface ManifestDirectoryOptions {
  readonly appPath: string | null
  readonly resourcesPath: string | null
}

export class DaidaiManifestConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DaidaiManifestConflictError'
  }
}

interface ManifestStoreState {
  readonly manifests: readonly DaidaiManifest[]
  readonly warnings: readonly string[]
  readonly loaded: boolean
}

let storeState: ManifestStoreState = { manifests: [], warnings: [], loaded: false }

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function stripBom(value: string): string {
  return value.charCodeAt(0) === 0xfeff ? value.slice(1) : value
}

/**
 * 读取并逐项校验目录中的清单。坏文件进入 warnings，重复 id 视为数据冲突抛错。
 * 目录本身不可读时直接抛出，由调用方决定回退目录。
 */
export async function loadManifestsFromDirectory(
  directory: string
): Promise<ManifestDirectoryLoad> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.toLocaleLowerCase('en-US').endsWith('.json'))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right, 'en-US'))

  const manifests: DaidaiManifest[] = []
  const warnings: string[] = []
  const seenIds = new Map<string, string>()

  for (const file of files) {
    const path = join(directory, file)
    let raw: string

    try {
      raw = await readFile(path, 'utf8')
    } catch (error) {
      warnings.push(`${file}：无法读取（${errorMessage(error)}），已跳过。`)
      continue
    }

    let parsed: unknown

    try {
      parsed = JSON.parse(stripBom(raw))
    } catch {
      warnings.push(`${file}：不是合法 JSON，已跳过。`)
      continue
    }

    const result = validateDaidaiManifest(parsed)

    if (!result.ok) {
      warnings.push(`${file}：${result.message}`)
      continue
    }

    const existingFile = seenIds.get(result.manifest.id)

    if (existingFile !== undefined) {
      throw new DaidaiManifestConflictError(
        `Daidai 清单 id 重复：${result.manifest.id}（${existingFile}、${file}）。`
      )
    }

    seenIds.set(result.manifest.id, file)
    manifests.push(result.manifest)
  }

  return { manifests, warnings }
}

export function manifestDirectoryCandidates(options: ManifestDirectoryOptions): string[] {
  const candidates: string[] = []

  if (options.appPath !== null) {
    candidates.push(join(options.appPath, 'resources', MANIFEST_DIRECTORY_NAME))
  }

  if (options.resourcesPath !== null) {
    candidates.push(
      join(options.resourcesPath, ASAR_UNPACKED_DIRECTORY, 'resources', MANIFEST_DIRECTORY_NAME)
    )
  }

  return [...new Set(candidates)]
}

async function defaultManifestDirectoryOptions(): Promise<ManifestDirectoryOptions> {
  let appPath: string | null = null

  try {
    const electron = await import('electron')
    const app = (electron as { app?: App }).app
    appPath = typeof app?.getAppPath === 'function' ? app.getAppPath() : null
  } catch {
    // 非 Electron 运行时（如单元测试）保持 null，由调用方决定回退。
  }

  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath

  return {
    appPath,
    resourcesPath:
      typeof resourcesPath === 'string' && resourcesPath.trim() !== '' ? resourcesPath : null
  }
}

/** 优先 app.getAppPath() 下的 resources，回退打包后的 app.asar.unpacked。 */
export async function ensureDaidaiManifestStore(): Promise<void> {
  if (storeState.loaded) {
    return
  }

  const options = await defaultManifestDirectoryOptions()
  const warnings: string[] = []

  for (const directory of manifestDirectoryCandidates(options)) {
    try {
      const loaded = await loadManifestsFromDirectory(directory)
      storeState = {
        manifests: loaded.manifests,
        warnings: [...warnings, ...loaded.warnings],
        loaded: true
      }
      return
    } catch (error) {
      if (error instanceof DaidaiManifestConflictError) {
        storeState = {
          manifests: [],
          warnings: [...warnings, error.message],
          loaded: true
        }
        return
      }

      warnings.push(`${directory}：${errorMessage(error)}`)
    }
  }

  storeState = { manifests: [], warnings, loaded: true }
}

/** 测试/显式目录加载入口；冲突会记录为警告且不加载任何清单。 */
export async function loadDaidaiManifestStoreFromDirectory(directory: string): Promise<void> {
  try {
    const loaded = await loadManifestsFromDirectory(directory)
    storeState = {
      manifests: loaded.manifests,
      warnings: loaded.warnings,
      loaded: true
    }
  } catch (error) {
    storeState = {
      manifests: [],
      warnings: [errorMessage(error)],
      loaded: true
    }
  }
}

export function listManifestSummaries(): readonly DaidaiManifestSummary[] {
  return storeState.manifests.map(daidaiManifestSummary)
}

export function findManifest(id: string): DaidaiManifest | null {
  return storeState.manifests.find((manifest) => manifest.id === id) ?? null
}

export function manifestStoreWarnings(): readonly string[] {
  return storeState.warnings
}

/** 仅供单元测试：清空模块级缓存。 */
export function _resetDaidaiManifestStoreForTests(): void {
  storeState = { manifests: [], warnings: [], loaded: false }
}
