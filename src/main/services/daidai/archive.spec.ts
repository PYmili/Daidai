// @vitest-environment node

import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ARCHIVE_MAX_ENTRIES,
  buildExpandArchiveScript,
  buildZipEntryListScript,
  installExtractedArchive,
  isPathWithin,
  isSafeArchiveEntryName,
  parseZipEntryLines,
  prepareStripRoot,
  validateArchiveEntries
} from './archive'

describe('validateArchiveEntries', () => {
  it('接受安全的相对路径', () => {
    const result = validateArchiveEntries([
      { name: 'node-v26.14.0-win-x64/', length: 0 },
      { name: 'node-v26.14.0-win-x64/node.exe', length: 1024 }
    ])

    expect(result.ok).toBe(true)
  })

  it('拒绝绝对路径、盘符、UNC 与 .. 段', () => {
    for (const name of [
      '/etc/passwd',
      'C:\\Windows\\evil.exe',
      '\\\\server\\share\\evil.exe',
      '../evil.exe',
      'dir/../../evil.exe',
      'dir/./evil.exe',
      '.. /evil.exe',
      'CON',
      'nul.txt',
      'dir./evil.exe',
      'bad\u0000name',
      'bad:stream'
    ]) {
      expect(isSafeArchiveEntryName(name), JSON.stringify(name)).toBe(false)
      expect(validateArchiveEntries([{ name, length: 1 }]).ok).toBe(false)
    }
  })

  it('限制条目数与解压总大小', () => {
    const tooMany = Array.from({ length: ARCHIVE_MAX_ENTRIES + 1 }, (_, index) => ({
      name: `file-${String(index)}.txt`,
      length: 0
    }))
    expect(validateArchiveEntries(tooMany).ok).toBe(false)

    expect(
      validateArchiveEntries([
        { name: 'a.bin', length: 2 * 1024 * 1024 * 1024 },
        { name: 'b.bin', length: 1 }
      ]).ok
    ).toBe(false)

    expect(validateArchiveEntries([{ name: 'a.bin', length: -1 }]).ok).toBe(false)
  })
})

describe('parseZipEntryLines', () => {
  it('解析 NDJSON 并忽略 BOM 与空行', () => {
    const raw = [
      '',
      JSON.stringify({ name: 'a.exe', length: 10 }),
      JSON.stringify({ name: 'dir/b.exe', length: 20 }),
      ''
    ].join('\r\n')

    expect(parseZipEntryLines(String.fromCharCode(0xfeff) + raw)).toEqual([
      { name: 'a.exe', length: 10 },
      { name: 'dir/b.exe', length: 20 }
    ])
  })

  it('格式错误返回 null', () => {
    expect(parseZipEntryLines('not json')).toBeNull()
    expect(parseZipEntryLines(JSON.stringify({ name: 'a.exe' }))).toBeNull()
  })
})

describe('archive scripts', () => {
  it('构造只读条目枚举与解压脚本', () => {
    const inspect = buildZipEntryListScript('C:\\Temp\\a.zip', 'C:\\Temp\\entries.ndjson')
    expect(inspect).toContain('[System.IO.Compression.ZipFile]::OpenRead')
    expect(inspect).toContain('ConvertTo-Json')
    expect(inspect).toContain('$archive.Dispose()')

    const expand = buildExpandArchiveScript('C:\\Temp\\a.zip', 'C:\\Temp\\extract')
    expect(expand).toContain('Expand-Archive')
    expect(expand).toContain("-LiteralPath 'C:\\Temp\\a.zip'")
    expect(expand).toContain("-DestinationPath 'C:\\Temp\\extract'")
  })
})

describe('prepareStripRoot', () => {
  let root = ''

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'daidai-strip-'))
  })

  afterEach(async () => {
    if (root !== '') {
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  it('stripComponents=0 直接返回解压目录', async () => {
    expect(await prepareStripRoot(root, 0)).toBe(root)
    expect(await prepareStripRoot(root, undefined)).toBe(root)
  })

  it('stripComponents=1 要求唯一顶层目录', async () => {
    const single = join(root, 'node-v26.14.0-win-x64')
    await mkdir(single)
    await writeFile(join(single, 'node.exe'), 'binary', 'utf8')

    expect(await prepareStripRoot(root, 1)).toBe(single)

    await mkdir(join(root, 'extra'))
    await expect(prepareStripRoot(root, 1)).rejects.toThrow('只有一个顶层目录')
  })

  it('stripComponents=1 存在顶层文件时拒绝', async () => {
    await mkdir(join(root, 'node'))
    await writeFile(join(root, 'README.txt'), 'text', 'utf8')

    await expect(prepareStripRoot(root, 1)).rejects.toThrow('只有一个顶层目录')
  })
})

describe('installExtractedArchive', () => {
  let root = ''

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'daidai-extract-'))
  })

  afterEach(async () => {
    if (root !== '') {
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  it('移动到 <store>/<id>/<version> 并校验可执行文件', async () => {
    const source = join(root, 'source')
    const store = join(root, 'store')
    await mkdir(source)
    await writeFile(join(source, 'ninja.exe'), 'binary', 'utf8')

    const installPath = await installExtractedArchive({
      storePath: store,
      installDirName: 'ninja',
      version: '1.13.2',
      sourceDir: source,
      executables: ['ninja.exe']
    })

    expect(installPath).toBe(join(store, 'ninja', '1.13.2'))
    expect((await stat(join(installPath, 'ninja.exe'))).isFile()).toBe(true)
  })

  it('升级覆盖时备份旧目录，成功后再删除备份', async () => {
    const source = join(root, 'source')
    const store = join(root, 'store')
    const target = join(store, 'ninja', '1.13.2')
    await mkdir(source)
    await mkdir(target, { recursive: true })
    await writeFile(join(source, 'ninja.exe'), 'new', 'utf8')
    await writeFile(join(target, 'old.txt'), 'old', 'utf8')

    const installPath = await installExtractedArchive({
      storePath: store,
      installDirName: 'ninja',
      version: '1.13.2',
      sourceDir: source,
      executables: ['ninja.exe']
    })

    expect(installPath).toBe(target)
    expect((await stat(join(target, 'ninja.exe'))).isFile()).toBe(true)
    await expect(stat(join(target, 'old.txt'))).rejects.toThrow()
    expect(await readdir(join(store, 'ninja'))).toEqual(['1.13.2'])
  })

  it('校验失败时删除新目录并恢复旧目录', async () => {
    const source = join(root, 'source')
    const store = join(root, 'store')
    const target = join(store, 'ninja', '1.13.2')
    await mkdir(source)
    await mkdir(target, { recursive: true })
    await writeFile(join(source, 'other.txt'), 'new', 'utf8')
    await writeFile(join(target, 'old.txt'), 'old', 'utf8')

    await expect(
      installExtractedArchive({
        storePath: store,
        installDirName: 'ninja',
        version: '1.13.2',
        sourceDir: source,
        executables: ['ninja.exe']
      })
    ).rejects.toThrow('缺少可执行文件')

    expect((await stat(join(target, 'old.txt'))).isFile()).toBe(true)
    await expect(stat(join(target, 'other.txt'))).rejects.toThrow()
    expect(await readdir(join(store, 'ninja'))).toEqual(['1.13.2'])
  })

  it('拒绝越界的目标与可执行文件路径', async () => {
    const source = join(root, 'source')
    const store = join(root, 'store')
    await mkdir(source)
    await writeFile(join(source, 'ninja.exe'), 'binary', 'utf8')

    await expect(
      installExtractedArchive({
        storePath: store,
        installDirName: 'ninja',
        version: '..\\..\\evil',
        sourceDir: source
      })
    ).rejects.toThrow('越界')

    await expect(
      installExtractedArchive({
        storePath: store,
        installDirName: 'ninja',
        version: '1.13.2',
        sourceDir: source,
        executables: ['../evil.exe']
      })
    ).rejects.toThrow('路径不安全')
  })
})

describe('isPathWithin', () => {
  it('严格判断子路径', () => {
    expect(isPathWithin('C:\\Store', 'C:\\Store\\ninja\\1.0.0')).toBe(true)
    expect(isPathWithin('C:\\Store', 'C:\\Store')).toBe(false)
    expect(isPathWithin('C:\\Store', 'C:\\Store2\\ninja')).toBe(false)
    expect(isPathWithin('C:\\Store', 'C:\\Windows\\evil')).toBe(false)
  })
})
