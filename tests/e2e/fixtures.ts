import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page
} from '@playwright/test'

interface DetectionUninstallFixture {
  displayName: string
  displayVersion?: string | null
  publisher?: string | null
  installLocation?: string | null
  displayIcon?: string | null
}

interface DetectionAppPathFixture {
  executableName: string
  path: string
}

interface DetectionStartMenuFixture {
  name: string
  target: string
}

interface DetectionAppxFixture {
  name: string
  version?: string | null
  installLocation?: string | null
  publisherDisplayName?: string | null
  publisher?: string | null
  packageFullName?: string | null
}

export interface DetectionFixture {
  uninstall?: readonly DetectionUninstallFixture[]
  appPaths?: readonly DetectionAppPathFixture[]
  startMenu?: readonly DetectionStartMenuFixture[]
  appx?: readonly DetectionAppxFixture[]
}

interface DaidaiFixtures {
  detection: DetectionFixture
  manualInstalled: string[]
  realScan: boolean
  app: ElectronApplication
  window: Page
}

const E2E_ROOT_PREFIX = '__E2E_ROOT__'

function isolatedEnv(root: string, realScan: boolean): Record<string, string> {
  const env: Record<string, string> = {}

  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value
    }
  }

  env.APPDATA = join(root, 'AppData', 'Roaming')
  env.LOCALAPPDATA = join(root, 'AppData', 'Local')
  env.USERPROFILE = join(root, 'UserProfile')
  env.HOME = join(root, 'UserProfile')
  env.DAIDAI_USER_DATA_DIR = join(root, 'UserData')
  env.DAIDAI_E2E_ENV_FILE = join(root, 'UserData', 'e2e-env.json')
  env.DAIDAI_E2E_STORAGE_PATHS_FILE = join(root, 'UserData', 'storage-paths.json')
  env.DAIDAI_E2E_MANUAL_INSTALLED_FILE = join(root, 'UserData', 'manual-installed.json')
  env.DAIDAI_E2E_SKIP_STORAGE_PATH_APPLY = '1'
  env.DAIDAI_ALLOW_NARROW_WINDOW = '1'

  if (realScan) {
    // 仅截图验收使用真实只读扫描；路径/用户目录仍被重定向到临时目录。
    delete env.DAIDAI_E2E_DETECTION_FILE
    delete env.DAIDAI_E2E_SKIP_EXECUTABLE_PROBE
    delete env.DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS
    delete env.DAIDAI_E2E_SKIP_KNOWN_PATHS
  } else {
    env.DAIDAI_E2E_DETECTION_FILE = join(root, 'UserData', 'e2e-detection.json')
    env.DAIDAI_E2E_SKIP_EXECUTABLE_PROBE = '1'
    env.DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS = '1'
    env.DAIDAI_E2E_SKIP_KNOWN_PATHS = '1'
    // 包管理器根目录也固定到临时目录，避免读写宿主机真实安装。
    env.SCOOP = join(root, 'Tools', 'Scoop')
    env.SCOOP_GLOBAL = join(root, 'Tools', 'ScoopGlobal')
    env.ChocolateyInstall = join(root, 'Tools', 'Chocolatey')
    env.SCOOP_CACHE = join(root, 'Tools', 'ScoopCache')
  }
  env.TEMP = join(root, 'Temp')
  env.TMP = join(root, 'Temp')

  // GitHub Actions 可能预置该变量，导致 Electron 以纯 Node 模式启动。
  delete env.ELECTRON_RUN_AS_NODE

  return env
}

/** 夹具路径必须声明在临时根目录下，避免测试触碰真实用户目录。 */
function resolveFixturePath(value: string, root: string): string {
  if (!value.startsWith(E2E_ROOT_PREFIX)) {
    throw new Error(`检测夹具路径必须以 ${E2E_ROOT_PREFIX} 开头：${value}`)
  }

  const resolvedRoot = resolve(root)
  const target = resolve(resolvedRoot, value.slice(E2E_ROOT_PREFIX.length).replace(/^[\\/]+/, ''))

  if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${sep}`)) {
    throw new Error(`检测夹具路径越出临时目录：${value}`)
  }

  return target
}

async function materializeDirectory(value: string, root: string): Promise<string> {
  const target = resolveFixturePath(value, root)
  await mkdir(target, { recursive: true })
  return target
}

async function materializeFile(value: string, root: string): Promise<string> {
  const target = resolveFixturePath(value, root)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, '')
  return target
}

interface ResolvedUninstallFixture {
  displayName: string
  displayVersion: string | null
  publisher: string | null
  installLocation: string | null
  displayIcon: string | null
}

interface ResolvedAppPathFixture {
  executableName: string
  path: string
}

interface ResolvedStartMenuFixture {
  name: string
  target: string
}

interface ResolvedAppxFixture {
  name: string
  version: string | null
  installLocation: string | null
  publisher: string | null
  publisherDisplayName: string | null
  packageFullName: string | null
}

/**
 * 把带 `__E2E_ROOT__` 前缀的夹具写成主进程可读取的 JSON，并创建对应目录/空文件，
 * 让 `detectWindowsSoftware` 的存在性校验成立。默认写出空清单。
 */
async function writeDetectionFixture(
  file: string,
  detection: DetectionFixture,
  root: string
): Promise<void> {
  const uninstall: ResolvedUninstallFixture[] = []

  for (const entry of detection.uninstall ?? []) {
    uninstall.push({
      displayName: entry.displayName,
      displayVersion: entry.displayVersion ?? null,
      publisher: entry.publisher ?? null,
      installLocation:
        entry.installLocation === undefined || entry.installLocation === null
          ? null
          : await materializeDirectory(entry.installLocation, root),
      displayIcon:
        entry.displayIcon === undefined || entry.displayIcon === null
          ? null
          : await materializeFile(entry.displayIcon, root)
    })
  }

  const appPaths: ResolvedAppPathFixture[] = []

  for (const entry of detection.appPaths ?? []) {
    appPaths.push({
      executableName: entry.executableName,
      path: await materializeFile(entry.path, root)
    })
  }

  const startMenu: ResolvedStartMenuFixture[] = []

  for (const entry of detection.startMenu ?? []) {
    startMenu.push({
      name: entry.name,
      target: await materializeFile(entry.target, root)
    })
  }

  const appx: ResolvedAppxFixture[] = []

  for (const entry of detection.appx ?? []) {
    appx.push({
      name: entry.name,
      version: entry.version ?? null,
      installLocation:
        entry.installLocation === undefined || entry.installLocation === null
          ? null
          : await materializeDirectory(entry.installLocation, root),
      publisher: entry.publisher ?? null,
      publisherDisplayName: entry.publisherDisplayName ?? null,
      packageFullName: entry.packageFullName ?? null
    })
  }

  await writeFile(
    file,
    `${JSON.stringify({ uninstall, appPaths, startMenu, appx }, null, 2)}\n`,
    'utf8'
  )
}

export const test = base.extend<DaidaiFixtures>({
  // 默认空清单：E2E 永不读取真实注册表/开始菜单；按 describe 用 test.use 覆盖。
  detection: [{}, { option: true }],
  // 默认不手动标记；用例可按需注入目录 itemId。
  manualInstalled: [[], { option: true }],
  // 默认确定性扫描；只有截图验收显式设置 realScan 才读取真实系统。
  realScan: [false, { option: true }],
  app: async ({ detection, manualInstalled, realScan }, use) => {
    const root = await mkdtemp(join(tmpdir(), 'daidai-e2e-'))
    const appData = join(root, 'AppData', 'Roaming')
    const localAppData = join(root, 'AppData', 'Local')
    const userProfile = join(root, 'UserProfile')
    const userData = join(root, 'UserData')
    const temp = join(root, 'Temp')

    await Promise.all([
      mkdir(appData, { recursive: true }),
      mkdir(localAppData, { recursive: true }),
      mkdir(userProfile, { recursive: true }),
      mkdir(userData, { recursive: true }),
      mkdir(temp, { recursive: true })
    ])
    await writeFile(join(userData, 'e2e-env.json'), '{}\n', 'utf8')
    await writeFile(
      join(userData, 'manual-installed.json'),
      `${JSON.stringify({ version: 1, itemIds: manualInstalled }, null, 2)}\n`,
      'utf8'
    )

    let electronApp: ElectronApplication | undefined

    try {
      if (!realScan) {
        await writeDetectionFixture(join(userData, 'e2e-detection.json'), detection, root)
      }

      electronApp = await electron.launch({
        args: ['--disable-gpu', `--user-data-dir=${userData}`, resolve(process.cwd())],
        env: isolatedEnv(root, realScan),
        timeout: 60_000
      })
      await use(electronApp)
    } finally {
      if (electronApp !== undefined) {
        await electronApp.close().catch(() => {})
      }
      await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(
        () => {}
      )
    }
  },
  window: async ({ app }, use, testInfo) => {
    const window = await app.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    // 模拟 CI runner 常见的窄桌面窗口，确保测试不依赖侧边栏可见性。
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setSize(1000, 700)
    })

    try {
      await use(window)
    } finally {
      if (testInfo.status !== testInfo.expectedStatus) {
        await window
          .screenshot({ path: testInfo.outputPath('failure.png'), fullPage: true })
          .catch(() => {})
      }
    }
  }
})

export { expect }
