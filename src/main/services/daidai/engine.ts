import { rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { DaidaiInstalledRecord } from '@shared/daidai-installed'
import type { DaidaiManifest } from '@shared/daidai-manifest'
import {
  isPathWithin,
  installPortableArchive,
  type PortableArchiveInstallOptions,
  type PortableArchiveInstallResult
} from './archive'
import { downloadVerifiedFile, type DownloadFileOptions, type DownloadedFile } from './download'
import { runDaidaiInstaller, type InstallerRunResult } from './installer'
import { readRecords, removeRecord, upsertRecord } from './installed-store'
import { findManifest } from './manifest-store'

export type DaidaiEnginePhase =
  'preparing' | 'downloading' | 'verifying' | 'installing' | 'extracting' | 'recording' | 'done'

export interface DaidaiEngineProgress {
  readonly phase: DaidaiEnginePhase
  readonly message: string
  readonly percent: number | null
}

export type DaidaiEngineProgressCallback = (progress: DaidaiEngineProgress) => void

export interface DaidaiEngineDependencies {
  readonly download?: (options: DownloadFileOptions) => Promise<DownloadedFile>
  readonly installPortable?: (
    options: PortableArchiveInstallOptions
  ) => Promise<PortableArchiveInstallResult>
  readonly runInstaller?: (
    manifest: DaidaiManifest,
    installerPath: string
  ) => Promise<InstallerRunResult>
  readonly now?: () => Date
}

export interface DaidaiInstallOptions {
  readonly manifest: DaidaiManifest
  readonly storePath: string
  readonly onProgress?: DaidaiEngineProgressCallback
  readonly dependencies?: DaidaiEngineDependencies
}

export interface DaidaiInstallSuccess {
  readonly ok: true
  readonly record: DaidaiInstalledRecord
}

export interface DaidaiEngineFailure {
  readonly ok: false
  readonly cancelled: boolean
  readonly message: string
}

export type DaidaiInstallResult = DaidaiInstallSuccess | DaidaiEngineFailure

export interface DaidaiUninstallOptions {
  readonly storePath: string
  readonly id: string
}

export type DaidaiUninstallResult =
  { readonly ok: true; readonly message: string } | DaidaiEngineFailure

export interface DaidaiUpgradeOptions {
  readonly storePath: string
  readonly id: string
  /** 显式清单优先；未提供时使用已加载清单中同 id 的最新项。 */
  readonly manifest?: DaidaiManifest
  readonly onProgress?: DaidaiEngineProgressCallback
  readonly dependencies?: DaidaiEngineDependencies
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * 下载 → 校验 → 安装/解压 → 写 installed.json。
 * 任何失败（含 UAC 取消、哈希/大小不符、可执行文件缺失）都不写安装记录。
 */
export async function installDaidaiPackage(
  options: DaidaiInstallOptions
): Promise<DaidaiInstallResult> {
  const manifest = options.manifest
  const dependencies = options.dependencies ?? {}
  const download = dependencies.download ?? downloadVerifiedFile
  const runInstaller = dependencies.runInstaller ?? ((item, path) => runDaidaiInstaller(item, path))
  const installPortable = dependencies.installPortable ?? installPortableArchive
  const now = dependencies.now ?? (() => new Date())
  const emit = (phase: DaidaiEnginePhase, message: string, percent: number | null): void => {
    options.onProgress?.({ phase, message, percent })
  }

  let downloaded: DownloadedFile | null = null

  try {
    emit('preparing', `准备下载 ${manifest.name} ${manifest.version}`, 0)
    const extension =
      manifest.strategy === 'portable' ? 'zip' : manifest.installerType === 'msi' ? 'msi' : 'exe'

    downloaded = await download({
      url: manifest.url,
      sha256: manifest.sha256,
      sizeBytes: manifest.sizeBytes,
      fileName: `${manifest.id}-${manifest.version}.${extension}`,
      onProgress: (progress) => {
        emit('downloading', `下载 ${manifest.name}：${String(progress.percent)}%`, progress.percent)
      }
    })

    emit('verifying', '安装包已通过大小与 SHA-256 校验', 100)
    let installPath: string | null = null

    if (manifest.strategy === 'installer') {
      emit(
        'installing',
        manifest.scope === 'machine'
          ? `等待 UAC 授权并运行 ${manifest.name} 安装器`
          : `运行 ${manifest.name} 安装器`,
        null
      )
      const result = await runInstaller(manifest, downloaded.filePath)

      if (result.cancelled) {
        emit('done', result.message, null)
        return { ok: false, cancelled: true, message: result.message }
      }

      if (!result.ok) {
        return { ok: false, cancelled: false, message: result.message }
      }
    } else {
      emit('extracting', '解压便携包', null)
      const result = await installPortable({
        manifest,
        archivePath: downloaded.filePath,
        storePath: options.storePath,
        onProgress: (message) => emit('extracting', message, null)
      })
      installPath = result.installPath
    }

    emit('recording', '写入 Daidai 安装记录', null)
    const record = await upsertRecord(options.storePath, {
      id: manifest.id,
      version: manifest.version,
      name: manifest.name,
      strategy: manifest.strategy,
      scope: manifest.scope,
      installPath,
      installedAt: now().toISOString(),
      sha256: manifest.sha256
    })

    emit('done', `${manifest.name} 安装完成`, 100)
    return { ok: true, record }
  } catch (error) {
    return { ok: false, cancelled: false, message: errorMessage(error) }
  } finally {
    if (downloaded !== null) {
      await rm(downloaded.tempDir, { recursive: true, force: true }).catch(() => {})
    }
  }
}

/**
 * P1 只支持卸载 Daidai 托管的 portable 安装；Windows 安装器安装的软件
 * 必须由用户在系统应用列表卸载，避免绕过安装器自身的卸载逻辑。
 */
export async function uninstallDaidaiPackage(
  options: DaidaiUninstallOptions
): Promise<DaidaiUninstallResult> {
  try {
    const records = await readRecords(options.storePath)
    const record = records.find((entry) => entry.id === options.id)

    if (record === undefined) {
      return { ok: false, cancelled: false, message: `未找到 Daidai 安装记录：${options.id}` }
    }

    if (record.strategy !== 'portable') {
      return {
        ok: false,
        cancelled: false,
        message: '该软件由 Windows 安装器安装，请在 Windows 应用列表卸载。'
      }
    }

    if (record.installPath === null) {
      return { ok: false, cancelled: false, message: '安装记录缺少安装路径，无法安全卸载。' }
    }

    const installPath = resolve(record.installPath)

    if (!isPathWithin(resolve(options.storePath), installPath)) {
      return {
        ok: false,
        cancelled: false,
        message: '安装路径不在 Daidai 数据目录内，拒绝删除。'
      }
    }

    await rm(installPath, { recursive: true, force: true })
    await removeRecord(options.storePath, options.id)

    return { ok: true, message: `已卸载 ${record.name ?? options.id}` }
  } catch (error) {
    return { ok: false, cancelled: false, message: errorMessage(error) }
  }
}

function sameWindowsPath(left: string, right: string): boolean {
  return resolve(left).toLocaleLowerCase('en-US') === resolve(right).toLocaleLowerCase('en-US')
}

/** 版本升级成功后删除旧版本目录；只在路径位于 Daidai 数据目录内时执行。 */
async function removePreviousInstallPath(
  storePath: string,
  previous: DaidaiInstalledRecord | null,
  current: DaidaiInstalledRecord
): Promise<void> {
  const previousPath = previous?.installPath

  if (previousPath === null || previousPath === undefined) {
    return
  }

  if (current.installPath !== null && sameWindowsPath(previousPath, current.installPath)) {
    return
  }

  if (!isPathWithin(resolve(storePath), resolve(previousPath))) {
    return
  }

  await rm(previousPath, { recursive: true, force: true }).catch(() => {})
}

/** portable 覆盖安装复用安装流程；installer 重新运行安装器。成功由 upsert 追加 history。 */
export async function upgradeDaidaiPackage(
  options: DaidaiUpgradeOptions
): Promise<DaidaiInstallResult> {
  const manifest = options.manifest ?? findManifest(options.id)

  if (manifest === null) {
    return { ok: false, cancelled: false, message: `没有可用的 Daidai 清单：${options.id}` }
  }

  const previous = await getInstalledRecord(options.storePath, options.id)
  const result = await installDaidaiPackage({
    manifest,
    storePath: options.storePath,
    ...(options.onProgress === undefined ? {} : { onProgress: options.onProgress }),
    ...(options.dependencies === undefined ? {} : { dependencies: options.dependencies })
  })

  if (!result.ok) {
    return result
  }

  await removePreviousInstallPath(options.storePath, previous, result.record)

  return result
}

export async function listInstalledDaidaiPackageIds(storePath: string): Promise<string[]> {
  const records = await readRecords(storePath)
  return records.map((record) => record.id)
}

export async function getInstalledRecord(
  storePath: string,
  id: string
): Promise<DaidaiInstalledRecord | null> {
  const records = await readRecords(storePath)
  return records.find((record) => record.id === id) ?? null
}
