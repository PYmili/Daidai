// @vitest-environment node

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SOFTWARE_CATALOG } from '@shared/catalog'
import type { DetectionEvidence } from '@shared/environment-scan'
import {
  EMPTY_WINDOWS_INVENTORY,
  detectWindowsSoftware,
  expandWindowsPath,
  normalizeDisplayIcon,
  parseWindowsInventory,
  readWindowsInventory,
  type AppPathEntry,
  type AppxEntry,
  type DetectedWindowsSoftware,
  type StartMenuEntry,
  type UninstallEntry,
  type WindowsInventory
} from './installed-apps'
import { runPowerShellCommand } from './package-managers/command'

vi.mock('./package-managers/command', () => ({
  runPowerShellCommand: vi.fn()
}))

const ENV: NodeJS.ProcessEnv = {
  LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local',
  PROGRAMFILES: 'C:\\Program Files',
  'PROGRAMFILES(X86)': 'C:\\Program Files (x86)',
  USERPROFILE: 'C:\\Users\\Alice'
}

const tempDirectories: string[] = []

function createTempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'daidai-detection-'))
  tempDirectories.push(directory)
  return directory
}

function inventory(partial: Partial<WindowsInventory>): WindowsInventory {
  return { ...EMPTY_WINDOWS_INVENTORY, ...partial }
}

function files(paths: readonly string[]): (path: string) => boolean {
  const existing = new Set(paths.map((path) => path.toLocaleLowerCase('en-US')))
  return (path) => existing.has(path.toLocaleLowerCase('en-US'))
}

function uninstallEntry(
  displayName: string,
  publisher: string | null,
  installLocation: string | null,
  displayIcon: string | null = null,
  displayVersion: string | null = null
): UninstallEntry {
  return { displayName, displayVersion, publisher, installLocation, displayIcon }
}

function detect(
  windowsInventory: WindowsInventory,
  existingPaths: readonly string[],
  env: NodeJS.ProcessEnv = ENV
): DetectedWindowsSoftware[] {
  return detectWindowsSoftware(SOFTWARE_CATALOG, windowsInventory, {
    env,
    fileExists: files(existingPaths)
  })
}

function itemIds(results: readonly DetectedWindowsSoftware[]): string[] {
  return results.map((result) => result.itemId)
}

function evidenceFor(
  results: readonly DetectedWindowsSoftware[],
  itemId: string
): readonly DetectionEvidence[] {
  return results.find((result) => result.itemId === itemId)?.evidence ?? []
}

function appPath(executableName: string, path: string): AppPathEntry {
  return { executableName, path }
}

function startMenu(name: string, target: string): StartMenuEntry {
  return { name, target }
}

function appxEntry(
  name: string,
  version: string | null = '1.0.0.0',
  installLocation: string | null = 'C:\\Program Files\\WindowsApps'
): AppxEntry {
  return {
    name,
    version,
    installLocation,
    publisher: 'CN=Microsoft Corporation',
    publisherDisplayName: 'Microsoft Corporation',
    packageFullName: `${name}_1.0.0.0_x64__8wekyb3d8bbwe`
  }
}

describe('parseWindowsInventory', () => {
  it('accepts BOM, CJK text and single objects', () => {
    const raw = `\uFEFF${JSON.stringify({
      uninstall: {
        displayName: '微信',
        displayVersion: '3.9.0',
        publisher: '腾讯',
        installLocation: 'C:\\Apps\\WeChat',
        displayIcon: '"C:\\Apps\\WeChat\\WeChat.exe",0'
      },
      appPaths: { executableName: 'wechat.exe', path: 'C:\\Apps\\WeChat\\WeChat.exe' },
      startMenu: { name: '微信', target: 'C:\\Apps\\WeChat\\WeChat.exe' },
      appx: {
        name: 'Microsoft.WindowsTerminal',
        version: '1.21.2911.0',
        installLocation: 'C:\\Program Files\\WindowsApps\\Microsoft.WindowsTerminal',
        publisher: 'CN=Microsoft Corporation',
        publisherDisplayName: 'Microsoft Corporation',
        packageFullName: 'Microsoft.WindowsTerminal_1.21.2911.0_x64__8wekyb3d8bbwe'
      }
    })}`

    const parsed = parseWindowsInventory(raw)

    expect(parsed.uninstall).toHaveLength(1)
    expect(parsed.uninstall[0]?.displayName).toBe('微信')
    expect(parsed.uninstall[0]?.displayIcon).toBe('C:\\Apps\\WeChat\\WeChat.exe')
    expect(parsed.appPaths).toEqual([
      { executableName: 'wechat.exe', path: 'C:\\Apps\\WeChat\\WeChat.exe' }
    ])
    expect(parsed.startMenu).toEqual([{ name: '微信', target: 'C:\\Apps\\WeChat\\WeChat.exe' }])
    expect(parsed.appx).toEqual([
      {
        name: 'Microsoft.WindowsTerminal',
        version: '1.21.2911.0',
        installLocation: 'C:\\Program Files\\WindowsApps\\Microsoft.WindowsTerminal',
        publisher: 'CN=Microsoft Corporation',
        publisherDisplayName: 'Microsoft Corporation',
        packageFullName: 'Microsoft.WindowsTerminal_1.21.2911.0_x64__8wekyb3d8bbwe'
      }
    ])
  })

  it('parses Appx arrays and drops malformed or duplicate packages', () => {
    const parsed = parseWindowsInventory(
      JSON.stringify({
        appx: [
          {
            name: 'Microsoft.PowerShell',
            version: '7.4.6.0',
            installLocation: 'C:\\Program Files\\WindowsApps\\Microsoft.PowerShell',
            publisher: 'CN=Microsoft Corporation',
            publisherDisplayName: 'Microsoft Corporation',
            packageFullName: 'Microsoft.PowerShell_7.4.6.0_x64__8wekyb3d8bbwe'
          },
          {
            name: 'Microsoft.PowerShell',
            version: '7.4.6.0',
            installLocation: 'C:\\Program Files\\WindowsApps\\Microsoft.PowerShell',
            publisher: 'CN=Microsoft Corporation',
            publisherDisplayName: 'Microsoft Corporation',
            packageFullName: 'Microsoft.PowerShell_7.4.6.0_x64__8wekyb3d8bbwe'
          },
          { name: '' },
          { version: '1.0.0.0' }
        ]
      })
    )

    expect(parsed.appx).toHaveLength(1)
    expect(parsed.appx[0]?.name).toBe('Microsoft.PowerShell')
    expect(parsed.appx[0]?.version).toBe('7.4.6.0')
  })

  it('returns empty sections for empty or malformed sections', () => {
    const empty = { uninstall: [], appPaths: [], startMenu: [], appx: [] }

    expect(parseWindowsInventory('')).toEqual(empty)
    expect(parseWindowsInventory('   ')).toEqual(empty)
    expect(parseWindowsInventory('{ "uninstall": 42, "appPaths": null }')).toEqual(empty)
  })

  it('throws for invalid JSON so callers can report a parse error', () => {
    expect(() => parseWindowsInventory('{not json')).toThrow()
  })

  it('drops malformed and duplicate entries', () => {
    const parsed = parseWindowsInventory(
      JSON.stringify({
        uninstall: [
          { displayName: 'App', displayVersion: '1.0', installLocation: 'C:\\App' },
          { displayName: 'App', displayVersion: '1.0', installLocation: 'C:\\App' },
          { displayName: '', installLocation: 'C:\\App' },
          { displayName: 42 }
        ],
        appPaths: [
          { executableName: 'app.exe' },
          { executableName: 'app.exe', path: 'C:\\App\\app.exe' },
          { executableName: 'app.exe', path: 'C:\\App\\app.exe' }
        ],
        startMenu: [{ name: 'App' }, { name: 'App', target: '' }, { name: 'App', target: '' }]
      })
    )

    expect(parsed.uninstall).toHaveLength(1)
    expect(parsed.appPaths).toHaveLength(1)
    expect(parsed.startMenu).toHaveLength(1)
  })
})

describe('normalizeDisplayIcon', () => {
  it('strips quotes and trailing icon indexes', () => {
    expect(normalizeDisplayIcon('"C:\\Program Files\\App\\app.exe",0')).toBe(
      'C:\\Program Files\\App\\app.exe'
    )
    expect(normalizeDisplayIcon('C:\\App\\app.exe,-1')).toBe('C:\\App\\app.exe')
    expect(normalizeDisplayIcon('"C:\\App\\app.exe"')).toBe('C:\\App\\app.exe')
    expect(normalizeDisplayIcon('C:\\App\\app.exe, 12')).toBe('C:\\App\\app.exe')
    expect(normalizeDisplayIcon('   ')).toBeNull()
  })
})

describe('expandWindowsPath', () => {
  it('expands %VAR% case-insensitively', () => {
    const expected = 'C:\\Users\\Alice\\AppData\\Local\\Programs\\Cursor\\Cursor.exe'

    expect(expandWindowsPath('%LOCALAPPDATA%\\Programs\\Cursor\\Cursor.exe', ENV)).toBe(expected)
    expect(expandWindowsPath('%localappdata%\\Programs\\Cursor\\Cursor.exe', ENV)).toBe(expected)
  })

  it('rejects missing variables, UNC paths and empty values', () => {
    expect(expandWindowsPath('%MISSING%\\app.exe', ENV)).toBeNull()
    expect(expandWindowsPath('\\\\server\\share\\app.exe', ENV)).toBeNull()
    expect(expandWindowsPath('//server/share/app.exe', ENV)).toBeNull()
    expect(expandWindowsPath('   ', ENV)).toBeNull()
  })
})

describe('detectWindowsSoftware', () => {
  it('detects App Paths executables and ignores unrelated keys', () => {
    const codePath = 'C:\\Program Files\\Microsoft VS Code\\Code.exe'
    const notepadPath = 'C:\\Windows\\notepad.exe'
    const results = detect(
      inventory({
        appPaths: [appPath('code.exe', codePath), appPath('notepad.exe', notepadPath)]
      }),
      [codePath, notepadPath]
    )

    expect(itemIds(results)).toEqual(['vscode'])
    expect(evidenceFor(results, 'vscode')[0]).toMatchObject({
      source: 'app-paths',
      name: 'code.exe',
      path: codePath
    })
  })

  it('requires an installable executable extension for App Paths', () => {
    const dllPath = 'C:\\Apps\\Code\\Code.dll'
    const results = detect(inventory({ appPaths: [appPath('code.exe', dllPath)] }), [dllPath])

    expect(itemIds(results)).not.toContain('vscode')
  })

  it('matches uninstall registry names with excludes and publisher guards', () => {
    const codeLocation = 'C:\\Apps\\Code'
    const insidersLocation = 'C:\\Apps\\Code Insiders'
    const mysqlLocation = 'C:\\Apps\\MySQL'
    const workbenchLocation = 'C:\\Apps\\MySQLWorkbench'
    const compassLocation = 'C:\\Apps\\Compass'
    const windowsPowerShellLocation = 'C:\\Windows\\System32\\WindowsPowerShell'
    const notepadLocation = 'C:\\Windows'
    const everythingLocation = 'C:\\Apps\\Everything'

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [
              uninstallEntry(
                'Microsoft Visual Studio Code (User)',
                'Microsoft Corporation',
                codeLocation,
                null,
                '1.95.0'
              )
            ]
          }),
          [codeLocation]
        )
      )
    ).toContain('vscode')

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [
              uninstallEntry(
                'Microsoft Visual Studio Code Insiders',
                'Microsoft Corporation',
                insidersLocation
              )
            ]
          }),
          [insidersLocation]
        )
      )
    ).not.toContain('vscode')

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [
              uninstallEntry(
                'MySQL Server 8.0',
                'Oracle Corporation',
                mysqlLocation,
                null,
                '8.0.40'
              )
            ]
          }),
          [mysqlLocation]
        )
      )
    ).toContain('mysql')

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [
              uninstallEntry('MySQL Workbench 8.0 CE', 'Oracle Corporation', workbenchLocation)
            ]
          }),
          [workbenchLocation]
        )
      )
    ).toEqual(['mysql-workbench'])

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [uninstallEntry('MySQL Shell', 'Oracle Corporation', workbenchLocation)]
          }),
          [workbenchLocation]
        )
      )
    ).toEqual([])

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [uninstallEntry('MongoDB Compass', 'MongoDB Inc.', compassLocation)]
          }),
          [compassLocation]
        )
      )
    ).toEqual(['mongodb-compass'])

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [
              uninstallEntry(
                'Windows PowerShell',
                'Microsoft Corporation',
                windowsPowerShellLocation
              )
            ]
          }),
          [windowsPowerShellLocation]
        )
      )
    ).toEqual([])

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [uninstallEntry('Windows Notepad', 'Microsoft Corporation', notepadLocation)]
          }),
          [notepadLocation]
        )
      )
    ).toEqual([])

    expect(
      itemIds(
        detect(
          inventory({
            uninstall: [uninstallEntry('Everything', 'Acme Software', everythingLocation)]
          }),
          [everythingLocation]
        )
      )
    ).not.toContain('everything')
  })

  it('detects Redis MSI and ignores RedisInsight', () => {
    const location = 'C:\\Program Files\\Redis'
    const results = detect(
      inventory({
        uninstall: [
          uninstallEntry('Redis', 'Redis', location),
          uninstallEntry('Redis Insight', 'Redis', location)
        ]
      }),
      [location]
    )

    expect(itemIds(results)).toEqual(['redis'])
  })

  it('does not match sibling tools for generic names', () => {
    const location = 'C:\\Apps\\Sibling'
    const results = detect(
      inventory({
        uninstall: [
          uninstallEntry('DB Browser for SQLite', 'DB Browser', location),
          uninstallEntry('Git Extensions', 'Git Extensions', location),
          uninstallEntry('JDK Mission Control', 'Oracle Corporation', location)
        ]
      }),
      [location]
    )

    expect(itemIds(results)).not.toContain('sqlite')
    expect(itemIds(results)).not.toContain('git')
    expect(itemIds(results)).not.toContain('java')
  })

  it('requires the install location or display icon to exist', () => {
    const results = detect(
      inventory({
        uninstall: [
          uninstallEntry('VLC media player', 'VideoLAN', 'C:\\Missing\\VLC', null, '3.0.21')
        ]
      }),
      []
    )

    expect(itemIds(results)).not.toContain('vlc')
  })

  it('falls back to an existing display icon path', () => {
    const iconPath = 'C:\\Apps\\VLC\\vlc.exe'
    const results = detect(
      inventory({
        uninstall: [
          uninstallEntry('VLC media player', 'VideoLAN', null, `"${iconPath}",0`, '3.0.21')
        ]
      }),
      [iconPath]
    )

    const evidence = evidenceFor(results, 'vlc')

    expect(evidence[0]).toMatchObject({
      source: 'uninstall-registry',
      version: '3.0.21',
      path: iconPath,
      detail: 'VideoLAN'
    })
  })

  it('matches start menu targets and ignores uninstallers or empty targets', () => {
    const mysqlPath = 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe'
    const workbenchPath = 'C:\\Program Files\\MySQL\\MySQL Workbench 8.0 CE\\MySQLWorkbench.exe'
    const compassPath = 'C:\\Program Files\\MongoDB Compass\\MongoDBCompass.exe'
    const uninstallerPath = 'C:\\Apps\\Foo\\uninstall.exe'
    const results = detect(
      inventory({
        startMenu: [
          startMenu('MySQL 8.0 Command Line Client', mysqlPath),
          startMenu('MySQL Workbench 8.0 CE', workbenchPath),
          startMenu('MongoDB Compass', compassPath),
          startMenu('Uninstall Foo', uninstallerPath),
          startMenu('Empty', '')
        ]
      }),
      [mysqlPath, workbenchPath, compassPath, uninstallerPath]
    )
    const ids = itemIds(results)

    expect(ids).toContain('mysql')
    expect(ids).toContain('mysql-workbench')
    expect(ids).toContain('mongodb-compass')
    expect(ids).not.toContain('mongodb')
    expect(evidenceFor(results, 'mysql')[0]).toMatchObject({
      source: 'start-menu',
      path: mysqlPath
    })
  })

  it('matches shortcut names even when the target executable name differs', () => {
    const target = 'C:\\Apps\\Sublime Text\\sublime_text_launcher.exe'
    const results = detect(inventory({ startMenu: [startMenu('Sublime Text', target)] }), [target])

    expect(itemIds(results)).toContain('sublime-text')
  })

  it('detects Appx packages by exact name without requiring file access', () => {
    const terminalLocation =
      'C:\\Program Files\\WindowsApps\\Microsoft.WindowsTerminal_1.21.2911.0_x64__8wekyb3d8bbwe'
    const results = detect(
      inventory({
        appx: [appxEntry('Microsoft.WindowsTerminal', '1.21.2911.0', terminalLocation)]
      }),
      []
    )

    expect(itemIds(results)).toEqual(['windows-terminal'])
    expect(evidenceFor(results, 'windows-terminal')[0]).toMatchObject({
      source: 'appx',
      provider: null,
      name: 'Microsoft.WindowsTerminal',
      version: '1.21.2911.0',
      path: terminalLocation,
      detail: 'Microsoft Corporation'
    })
  })

  it('matches Appx package names case-insensitively and by configured prefix', () => {
    const results = detect(
      inventory({
        appx: [
          appxEntry('microsoft.powershell', '7.4.6.0'),
          appxEntry('PythonSoftwareFoundation.Python.3.12', '3.12.8.0')
        ]
      }),
      []
    )

    expect(itemIds(results)).toContain('powershell')
    expect(itemIds(results)).toContain('python')
    expect(evidenceFor(results, 'powershell')[0]).toMatchObject({
      source: 'appx',
      version: '7.4.6.0'
    })
    expect(evidenceFor(results, 'python')[0]).toMatchObject({
      source: 'appx',
      version: '3.12.8.0'
    })
  })

  it('does not report Appx packages without a configured mapping', () => {
    const results = detect(
      inventory({
        appx: [
          appxEntry('Microsoft.WindowsTerminalPreview'),
          appxEntry('Microsoft.SomeUnrelatedApp'),
          appxEntry('PythonSoftwareFoundation.SomethingElse')
        ]
      }),
      []
    )

    expect(itemIds(results)).toEqual([])
  })

  it('ignores non-executable shortcut targets and excluded shortcut names', () => {
    const iconTarget = 'C:\\Apps\\Code\\icon.dll'
    const insidersTarget = 'C:\\Apps\\Code Insiders\\Code - Insiders.exe'
    const results = detect(
      inventory({
        startMenu: [
          startMenu('Visual Studio Code', iconTarget),
          startMenu('Visual Studio Code Insiders', insidersTarget)
        ]
      }),
      [iconTarget, insidersTarget]
    )

    expect(itemIds(results)).not.toContain('vscode')
  })

  it('does not treat a non-executable display icon as installation proof', () => {
    const iconPath = 'C:\\Apps\\VLC\\vlc.ico'
    const results = detect(
      inventory({
        uninstall: [uninstallEntry('VLC media player', 'VideoLAN', null, `"${iconPath}",0`)]
      }),
      [iconPath]
    )

    expect(itemIds(results)).not.toContain('vlc')
  })

  it('uses expanded known paths when the executable exists', () => {
    const cursorPath = 'C:\\Users\\Alice\\AppData\\Local\\Programs\\cursor\\Cursor.exe'
    const results = detect(inventory({}), [cursorPath])

    expect(itemIds(results)).toEqual(['cursor'])
    expect(evidenceFor(results, 'cursor')[0]).toMatchObject({
      source: 'known-path',
      path: cursorPath
    })
  })

  it('can skip known paths for deterministic E2E', () => {
    const cursorPath = 'C:\\Users\\Alice\\AppData\\Local\\Programs\\cursor\\Cursor.exe'
    const results = detectWindowsSoftware(SOFTWARE_CATALOG, inventory({}), {
      env: ENV,
      fileExists: files([cursorPath]),
      skipKnownPaths: true
    })

    expect(itemIds(results)).not.toContain('cursor')
  })

  it('detects .NET SDK by the sdk directory, not the runtime host', () => {
    const sdkPath = 'C:\\Program Files\\dotnet\\sdk'
    const runtimePath = 'C:\\Program Files\\dotnet\\dotnet.exe'

    expect(itemIds(detect(inventory({}), [sdkPath]))).toContain('dotnet-sdk')
    expect(itemIds(detect(inventory({}), [runtimePath]))).not.toContain('dotnet-sdk')
  })

  it('does not throw when expected environment variables are missing', () => {
    expect(() => detect(inventory({}), [], {})).not.toThrow()
  })

  it('caps evidence at six entries per item', () => {
    const targets = Array.from({ length: 8 }, (_, index) => `C:\\Apps\\Code\\${index}\\Code.exe`)
    const results = detect(
      inventory({
        startMenu: targets.map((target, index) => startMenu(`Code ${index}`, target))
      }),
      targets
    )
    const evidence = evidenceFor(results, 'vscode')

    expect(evidence).toHaveLength(6)
  })

  it('returns nothing for an empty inventory', () => {
    expect(detect(inventory({}), [])).toEqual([])
  })
})

describe('readWindowsInventory', () => {
  const originalFixture = process.env.DAIDAI_E2E_DETECTION_FILE

  beforeEach(() => {
    vi.mocked(runPowerShellCommand).mockReset()
  })

  afterEach(() => {
    if (originalFixture === undefined) {
      delete process.env.DAIDAI_E2E_DETECTION_FILE
    } else {
      process.env.DAIDAI_E2E_DETECTION_FILE = originalFixture
    }

    for (const directory of tempDirectories.splice(0)) {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('reads the E2E fixture file without PowerShell', async () => {
    const directory = createTempDirectory()
    const file = join(directory, 'inventory.json')

    writeFileSync(
      file,
      JSON.stringify({
        uninstall: [uninstallEntry('VLC media player', 'VideoLAN', 'C:\\Apps\\VLC', null, '3.0.21')]
      }),
      'utf8'
    )
    process.env.DAIDAI_E2E_DETECTION_FILE = file

    const result = await readWindowsInventory()

    expect(result.error).toBeNull()
    expect(result.inventory.uninstall[0]?.displayName).toBe('VLC media player')
    expect(runPowerShellCommand).not.toHaveBeenCalled()
  })

  it('returns an empty inventory and an error when the fixture is missing', async () => {
    process.env.DAIDAI_E2E_DETECTION_FILE = join(createTempDirectory(), 'missing.json')

    const result = await readWindowsInventory()

    expect(result.inventory).toEqual(EMPTY_WINDOWS_INVENTORY)
    expect(result.error).not.toBeNull()
    expect(result.error).not.toContain('Alice')
  })

  it('parses PowerShell output', async () => {
    delete process.env.DAIDAI_E2E_DETECTION_FILE
    vi.mocked(runPowerShellCommand).mockResolvedValueOnce(
      JSON.stringify({
        appPaths: [appPath('code.exe', 'C:\\Apps\\Code\\Code.exe')]
      })
    )

    const result = await readWindowsInventory()

    expect(result.error).toBeNull()
    expect(result.inventory.appPaths).toEqual([appPath('code.exe', 'C:\\Apps\\Code\\Code.exe')])
  })

  it('degrades to an empty inventory when PowerShell fails', async () => {
    delete process.env.DAIDAI_E2E_DETECTION_FILE
    vi.mocked(runPowerShellCommand).mockRejectedValueOnce(new Error('boom'))

    const result = await readWindowsInventory()

    expect(result.inventory).toEqual(EMPTY_WINDOWS_INVENTORY)
    expect(result.error).not.toBeNull()
  })
})
