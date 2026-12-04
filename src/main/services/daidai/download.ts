import { createHash } from 'node:crypto'
import { mkdtemp, open, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const DEFAULT_TIMEOUT_MS = 15 * 60_000
const DOWNLOAD_FILE_NAME = 'package.download'

export type FetchImplementation = (input: string, init?: RequestInit) => Promise<Response>

export interface DownloadProgress {
  readonly downloadedBytes: number
  readonly totalBytes: number
  readonly percent: number
}

export interface DownloadFileOptions {
  readonly url: string
  readonly sha256: string
  readonly sizeBytes: number
  /** 临时文件名，必须带真实扩展名（.zip/.exe/.msi）；不能包含路径分隔符。 */
  readonly fileName?: string
  readonly destinationDir?: string
  readonly fetchImpl?: FetchImplementation
  readonly onProgress?: (progress: DownloadProgress) => void
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}

export interface DownloadedFile {
  readonly filePath: string
  readonly tempDir: string
  readonly bytes: number
  readonly sha256: string
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function cloneFetch(fetchImpl: FetchImplementation): FetchImplementation {
  return (input, init) => fetchImpl(input, init)
}

/**
 * 优先 Electron `net.fetch`（沿用系统代理/证书），Node 环境回退全局 fetch。
 * 返回绑定后的函数，避免把方法引用从 net 对象上剥离。
 */
export async function resolveFetchImplementation(): Promise<FetchImplementation> {
  try {
    const electron = await import('electron')
    const net = (
      electron as { net?: { fetch?: (input: string, init?: RequestInit) => Promise<Response> } }
    ).net
    const netFetch = net?.fetch

    if (typeof netFetch === 'function' && net !== undefined) {
      return (input, init) => netFetch.call(net, input, init)
    }
  } catch {
    // 非 Electron 运行时回退到 Node fetch。
  }

  return (input, init) => fetch(input, init)
}

function percentOf(downloadedBytes: number, totalBytes: number): number {
  if (totalBytes <= 0) {
    return 0
  }

  return Math.min(100, Math.floor((downloadedBytes / totalBytes) * 100))
}

/** 临时文件必须保留真实扩展名，PowerShell 的 Expand-Archive/Start-Process 依赖它。 */
export function downloadFileName(value: string | undefined): string {
  if (value === undefined) {
    return DOWNLOAD_FILE_NAME
  }

  const trimmed = value.trim()

  if (trimmed === '' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmed)) {
    throw new Error('下载文件名无效。')
  }

  return trimmed
}

/**
 * 流式下载到临时文件并同时计算 SHA-256；大小或哈希不匹配时删除整个临时目录。
 * 只接受清单内的 HTTPS 地址与 HTTPS 最终地址，信任根始终是 SHA-256。
 */
export async function downloadVerifiedFile(options: DownloadFileOptions): Promise<DownloadedFile> {
  const requestUrl = new URL(options.url)

  if (requestUrl.protocol !== 'https:') {
    throw new Error('只允许从 HTTPS 地址下载。')
  }

  const fetchImpl = cloneFetch(options.fetchImpl ?? (await resolveFetchImplementation()))
  const tempDir = await mkdtemp(join(options.destinationDir ?? tmpdir(), 'daidai-download-'))
  const filePath = join(tempDir, downloadFileName(options.fileName))
  const partPath = `${filePath}.part`
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const externalSignal = options.signal
  const onExternalAbort = (): void => controller.abort()

  if (externalSignal !== undefined) {
    if (externalSignal.aborted) {
      controller.abort()
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  let handle: Awaited<ReturnType<typeof open>> | null = null

  try {
    const response = await fetchImpl(options.url, {
      signal: controller.signal,
      redirect: 'follow'
    })

    const finalUrl = new URL(response.url === '' ? options.url : response.url)

    if (finalUrl.protocol !== 'https:') {
      throw new Error(`下载最终地址必须使用 HTTPS：${finalUrl.href}`)
    }

    if (!response.ok) {
      throw new Error(`下载失败：HTTP ${String(response.status)}`)
    }

    if (response.body === null) {
      throw new Error('下载响应没有内容。')
    }

    handle = await open(partPath, 'w')
    const hash = createHash('sha256')
    const reader = response.body.getReader()
    let downloadedBytes = 0

    try {
      for (;;) {
        const chunk = await reader.read()

        if (chunk.done) {
          break
        }

        const value = chunk.value

        if (value === undefined) {
          continue
        }

        downloadedBytes += value.byteLength

        if (downloadedBytes > options.sizeBytes) {
          throw new Error('下载内容超过清单声明的大小。')
        }

        hash.update(value)
        await handle.write(value)
        options.onProgress?.({
          downloadedBytes,
          totalBytes: options.sizeBytes,
          percent: percentOf(downloadedBytes, options.sizeBytes)
        })
      }
    } finally {
      reader.releaseLock()
    }

    await handle.close()
    handle = null

    if (downloadedBytes !== options.sizeBytes) {
      throw new Error(
        `下载大小与清单不符：期望 ${String(options.sizeBytes)} 字节，实际 ${String(
          downloadedBytes
        )} 字节。`
      )
    }

    const digest = hash.digest('hex')

    if (digest !== options.sha256) {
      throw new Error('SHA-256 校验失败，安装包可能已损坏或被篡改。')
    }

    await rename(partPath, filePath)
    options.onProgress?.({
      downloadedBytes,
      totalBytes: options.sizeBytes,
      percent: 100
    })

    return { filePath, tempDir, bytes: downloadedBytes, sha256: digest }
  } catch (error) {
    if (handle !== null) {
      await handle.close().catch(() => {})
    }

    await rm(tempDir, { recursive: true, force: true }).catch(() => {})

    if (externalSignal?.aborted === true) {
      throw new Error('下载已取消。', { cause: error })
    }

    if (controller.signal.aborted) {
      throw new Error('下载超时。', { cause: error })
    }

    throw error instanceof Error ? error : new Error(errorMessage(error))
  } finally {
    clearTimeout(timer)

    if (externalSignal !== undefined) {
      externalSignal.removeEventListener('abort', onExternalAbort)
    }
  }
}
