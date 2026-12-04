// @vitest-environment node

import { describe, expect, it } from 'vitest'
import type { DaidaiManifest } from '@shared/daidai-manifest'
import { validateDaidaiManifest } from '@shared/daidai-manifest'
import type { ScriptRunResult } from '../elevation'
import { buildInstallerScript, runDaidaiInstaller, type InstallerScriptRunner } from './installer'

const SHA256 = 'd'.repeat(64)
const INSTALLER_PATH = 'C:\\Temp\\7z2606-x64.exe'

function manifest(overrides: Record<string, unknown> = {}): DaidaiManifest {
  const result = validateDaidaiManifest({
    schemaVersion: 1,
    id: '7zip',
    name: '7-Zip',
    version: '26.06',
    strategy: 'installer',
    installerType: 'nsis',
    scope: 'machine',
    arch: 'x64',
    url: 'https://www.7-zip.org/a/7z2606-x64.exe',
    sha256: SHA256,
    sizeBytes: 1659704,
    silentArgs: ['/S'],
    ...overrides
  })

  if (!result.ok) {
    throw new Error(result.message)
  }

  return result.manifest
}

function runnerResult(overrides: Partial<ScriptRunResult> = {}): ScriptRunResult {
  return {
    ok: true,
    cancelled: false,
    exitCode: 0,
    output: 'ok',
    error: null,
    ...overrides
  }
}

describe('buildInstallerScript', () => {
  it('构造 NSIS Start-Process 脚本并透传退出码', () => {
    const script = buildInstallerScript(manifest(), INSTALLER_PATH)

    expect(script).toContain(
      `Start-Process -FilePath 'C:\\Temp\\7z2606-x64.exe' -ArgumentList '/S' -Wait -PassThru`
    )
    expect(script).toContain('exit $process.ExitCode')
  })

  it('构造 MSI msiexec 脚本并引用含空格的安装包路径', () => {
    const script = buildInstallerScript(
      manifest({
        id: 'cmake',
        installerType: 'msi',
        silentArgs: ['/qn', '/norestart', 'ALLUSERS=1'],
        url: 'https://cmake.org/files/v4.5/cmake-4.5.1-windows-x86_64.msi'
      }),
      'C:\\Temp Folder\\cmake.msi'
    )

    expect(script).toContain(
      `Start-Process -FilePath 'msiexec.exe' -ArgumentList '/i "C:\\Temp Folder\\cmake.msi" /qn /norestart ALLUSERS=1' -Wait -PassThru`
    )
  })

  it('转义单引号', () => {
    const script = buildInstallerScript(manifest(), "C:\\Temp\\it's.exe")
    expect(script).toContain("'C:\\Temp\\it''s.exe'")
  })

  it('声明 signaturePublisher 时校验 Authenticode', () => {
    const script = buildInstallerScript(
      manifest({ signaturePublisher: "Igor Pavlov's 7-Zip" }),
      INSTALLER_PATH
    )

    expect(script).toContain('Get-AuthenticodeSignature')
    expect(script).toContain("-ne 'Valid'")
    expect(script).toContain("'Igor Pavlov''s 7-Zip'")
    expect(script).toContain('[StringComparison]::OrdinalIgnoreCase')
  })

  it('拒绝 portable 清单', () => {
    expect(() =>
      buildInstallerScript(
        manifest({
          strategy: 'portable',
          installerType: undefined,
          silentArgs: undefined,
          url: 'https://example.com/a.zip'
        }),
        INSTALLER_PATH
      )
    ).toThrow('installer')
  })
})

describe('runDaidaiInstaller', () => {
  it('退出码 0 与 3010 视为成功', async () => {
    const zero = await runDaidaiInstaller(manifest(), INSTALLER_PATH, {
      runner: async () => runnerResult({ exitCode: 0 })
    })
    expect(zero.ok).toBe(true)
    expect(zero.cancelled).toBe(false)

    const reboot = await runDaidaiInstaller(manifest(), INSTALLER_PATH, {
      runner: async () => runnerResult({ ok: false, exitCode: 3010 })
    })
    expect(reboot.ok).toBe(true)
    expect(reboot.message).toContain('重启')
  })

  it('1223 与 runner.cancelled 视为 UAC 取消', async () => {
    const byCode = await runDaidaiInstaller(manifest(), INSTALLER_PATH, {
      runner: async () => runnerResult({ ok: false, exitCode: 1223, error: 'cancelled' })
    })
    expect(byCode.cancelled).toBe(true)
    expect(byCode.ok).toBe(false)

    const byFlag = await runDaidaiInstaller(manifest(), INSTALLER_PATH, {
      runner: async () => runnerResult({ ok: false, cancelled: true, exitCode: null })
    })
    expect(byFlag.cancelled).toBe(true)
  })

  it('其他非零退出码失败并保留错误', async () => {
    const result = await runDaidaiInstaller(manifest(), INSTALLER_PATH, {
      runner: async () => runnerResult({ ok: false, exitCode: 1603, error: '安装失败' })
    })

    expect(result.ok).toBe(false)
    expect(result.cancelled).toBe(false)
    expect(result.message).toBe('安装失败')
  })

  it('machine scope 提权，user scope 不提权', async () => {
    const elevations: boolean[] = []
    const runner: InstallerScriptRunner = async (_name, _body, options) => {
      elevations.push(options.elevate === true)
      return runnerResult({ ok: false, exitCode: 3010 })
    }

    await runDaidaiInstaller(manifest(), INSTALLER_PATH, { runner })
    await runDaidaiInstaller(
      manifest({
        id: 'user-tool',
        scope: 'user',
        silentArgs: ['/S'],
        url: 'https://example.com/user-tool.exe'
      }),
      INSTALLER_PATH,
      { runner }
    )

    expect(elevations).toEqual([true, false])
  })
})
