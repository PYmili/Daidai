// @vitest-environment node

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appendRunLog, clearRunLogs, listRunLogs } from './runs'

let root = ''

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'daidai-runs-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('run log storage', () => {
  it('appends and lists newest first', async () => {
    await appendRunLog(root, {
      at: '2026-11-30T10:00:00.000Z',
      kind: 'install',
      title: '安装 Git',
      status: 'success',
      detail: 'Scoop'
    })
    await appendRunLog(root, {
      at: '2026-11-30T11:00:00.000Z',
      kind: 'mirror',
      title: '切换 npmmirror',
      status: 'failed',
      detail: '写入失败'
    })

    const all = await listRunLogs(root, null)
    expect(all.map((entry) => entry.title)).toEqual(['切换 npmmirror', '安装 Git'])

    const filtered = await listRunLogs(root, { kind: 'install' })
    expect(filtered).toHaveLength(1)
    expect(filtered[0]?.title).toBe('安装 Git')
  })

  it('truncates long output and clears logs', async () => {
    const entry = await appendRunLog(root, {
      kind: 'install',
      title: '长输出',
      status: 'failed',
      detail: '测试',
      output: 'x'.repeat(10_000)
    })

    expect(entry.output?.length).toBeLessThan(10_000)
    expect(entry.output).toContain('输出已截断')

    await clearRunLogs(root)
    expect(await listRunLogs(root, null)).toEqual([])
  })
})
