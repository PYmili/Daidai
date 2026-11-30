// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { filterRunLogs, normalizeRunLogQuery, parseRunLogLines, type RunLogEntry } from './runs'

const entries: readonly RunLogEntry[] = [
  {
    id: '1',
    at: '2026-11-30T10:00:00.000Z',
    kind: 'install',
    title: '安装 Node.js LTS',
    status: 'success',
    detail: 'Scoop 用户级安装完成',
    output: 'nodejs-lts installed'
  },
  {
    id: '2',
    at: '2026-11-30T10:05:00.000Z',
    kind: 'mirror',
    title: '切换 npmmirror',
    status: 'failed',
    detail: '写入 .npmrc 失败'
  },
  {
    id: '3',
    at: '2026-11-30T10:10:00.000Z',
    kind: 'env',
    title: '设置 JAVA_HOME',
    status: 'success',
    detail: '用户级变量'
  }
]

describe('run logs', () => {
  it('filters by kind, status, and query', () => {
    expect(filterRunLogs(entries, { kind: 'mirror' }).map((entry) => entry.id)).toEqual(['2'])
    expect(filterRunLogs(entries, { status: 'success' }).map((entry) => entry.id)).toEqual([
      '1',
      '3'
    ])
    expect(filterRunLogs(entries, { query: 'npm' }).map((entry) => entry.id)).toEqual(['2'])
    expect(filterRunLogs(entries, { query: 'node' }).map((entry) => entry.id)).toEqual(['1'])
    expect(filterRunLogs(entries, { kind: 'all', status: 'all' })).toHaveLength(3)
  })

  it('normalizes untrusted queries', () => {
    expect(normalizeRunLogQuery(null)).toEqual({})
    expect(
      normalizeRunLogQuery({ kind: 'bogus', status: 'good', query: '  x  ', limit: 9999 })
    ).toEqual({
      kind: undefined,
      status: undefined,
      query: 'x',
      limit: 500
    })
  })

  it('parses JSONL lines and skips corrupted rows', () => {
    const raw = [
      JSON.stringify(entries[0]),
      'not json',
      '',
      JSON.stringify(entries[1]),
      JSON.stringify({ id: 'broken' })
    ].join('\n')

    expect(parseRunLogLines(raw).map((entry) => entry.id)).toEqual(['1', '2'])
  })
})
