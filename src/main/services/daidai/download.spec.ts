// @vitest-environment node

import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { downloadVerifiedFile, type DownloadProgress, type FetchImplementation } from './download'

const URL = 'https://example.com/package.zip'

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

function fakeResponse(
  buffer: Buffer,
  options: { readonly url?: string; readonly status?: number; readonly ok?: boolean } = {}
): Response {
  const body = new Response(new Uint8Array(buffer))

  return {
    ok: options.ok ?? true,
    status: options.status ?? 200,
    url: options.url ?? URL,
    body: body.body
  } as unknown as Response
}

describe('downloadVerifiedFile', () => {
  let root = ''

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'daidai-download-test-'))
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    if (root !== '') {
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  it('流式写入并校验大小与 SHA-256，同时报告进度', async () => {
    const content = Buffer.from('daidai download payload')
    const progress: DownloadProgress[] = []
    const fetchImpl: FetchImplementation = async () => fakeResponse(content)

    const result = await downloadVerifiedFile({
      url: URL,
      sha256: sha256(content),
      sizeBytes: content.length,
      destinationDir: root,
      fetchImpl,
      onProgress: (event) => progress.push(event)
    })

    expect(result.bytes).toBe(content.length)
    expect(result.sha256).toBe(sha256(content))
    expect(await readFile(result.filePath)).toEqual(content)
    expect(progress.at(-1)?.percent).toBe(100)
    expect(progress.some((event) => event.downloadedBytes === content.length)).toBe(true)
  })

  it('使用带真实扩展名的临时文件名', async () => {
    const content = Buffer.from('zip payload')
    const fetchImpl: FetchImplementation = async () => fakeResponse(content)

    const result = await downloadVerifiedFile({
      url: URL,
      sha256: sha256(content),
      sizeBytes: content.length,
      fileName: 'uv-0.13.13.zip',
      destinationDir: root,
      fetchImpl
    })

    expect(basename(result.filePath)).toBe('uv-0.13.13.zip')
  })

  it('哈希不匹配时删除临时目录', async () => {
    const content = Buffer.from('tampered')
    const fetchImpl: FetchImplementation = async () => fakeResponse(content)

    await expect(
      downloadVerifiedFile({
        url: URL,
        sha256: 'c'.repeat(64),
        sizeBytes: content.length,
        destinationDir: root,
        fetchImpl
      })
    ).rejects.toThrow('SHA-256')

    expect(await readdir(root)).toEqual([])
  })

  it('大小不匹配或超过声明大小时失败并清理', async () => {
    const content = Buffer.from('12345')
    const fetchImpl: FetchImplementation = async () => fakeResponse(content)

    await expect(
      downloadVerifiedFile({
        url: URL,
        sha256: sha256(content),
        sizeBytes: content.length + 1,
        destinationDir: root,
        fetchImpl
      })
    ).rejects.toThrow('下载大小')

    expect(await readdir(root)).toEqual([])

    await expect(
      downloadVerifiedFile({
        url: URL,
        sha256: sha256(content),
        sizeBytes: content.length - 1,
        destinationDir: root,
        fetchImpl
      })
    ).rejects.toThrow('超过清单声明的大小')

    expect(await readdir(root)).toEqual([])
  })

  it('拒绝非 HTTPS 最终地址与失败响应', async () => {
    const content = Buffer.from('content')

    await expect(
      downloadVerifiedFile({
        url: URL,
        sha256: sha256(content),
        sizeBytes: content.length,
        destinationDir: root,
        fetchImpl: async () => fakeResponse(content, { url: 'http://example.com/file.zip' })
      })
    ).rejects.toThrow('最终地址必须使用 HTTPS')

    await expect(
      downloadVerifiedFile({
        url: URL,
        sha256: sha256(content),
        sizeBytes: content.length,
        destinationDir: root,
        fetchImpl: async () => fakeResponse(content, { ok: false, status: 404 })
      })
    ).rejects.toThrow('HTTP 404')

    expect(await readdir(root)).toEqual([])
  })

  it('拒绝非 HTTPS 请求地址且不调用 fetch', async () => {
    const fetchImpl = vi.fn<FetchImplementation>()

    await expect(
      downloadVerifiedFile({
        url: 'http://example.com/package.zip',
        sha256: 'c'.repeat(64),
        sizeBytes: 1,
        destinationDir: root,
        fetchImpl
      })
    ).rejects.toThrow('只允许从 HTTPS')

    expect(fetchImpl).not.toHaveBeenCalled()
    expect(await readdir(root)).toEqual([])
  })

  it('外部取消时清理并返回取消错误', async () => {
    const controller = new AbortController()
    const fetchImpl: FetchImplementation = async (_input, init) => {
      if (init?.signal?.aborted === true) {
        throw new Error('aborted')
      }

      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
      })
    }

    const promise = downloadVerifiedFile({
      url: URL,
      sha256: 'c'.repeat(64),
      sizeBytes: 10,
      destinationDir: root,
      fetchImpl,
      signal: controller.signal,
      timeoutMs: 60_000
    })

    controller.abort()

    await expect(promise).rejects.toThrow('下载已取消')
    expect(await readdir(root)).toEqual([])
  })
})
