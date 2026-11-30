import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page
} from '@playwright/test'

interface DaidaiFixtures {
  app: ElectronApplication
  window: Page
}

function isolatedEnv(root: string): Record<string, string> {
  const env: Record<string, string> = {}

  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value
    }
  }

  env.APPDATA = join(root, 'AppData', 'Roaming')
  env.LOCALAPPDATA = join(root, 'AppData', 'Local')
  env.DAIDAI_USER_DATA_DIR = join(root, 'UserData')
  env.TEMP = join(root, 'Temp')
  env.TMP = join(root, 'Temp')

  // GitHub Actions 可能预置该变量，导致 Electron 以纯 Node 模式启动。
  delete env.ELECTRON_RUN_AS_NODE

  return env
}

export const test = base.extend<DaidaiFixtures>({
  // Playwright 要求 fixture 首参使用对象解构；该 fixture 不依赖其他 fixture。
  // eslint-disable-next-line no-empty-pattern
  app: async ({}, use) => {
    const root = await mkdtemp(join(tmpdir(), 'daidai-e2e-'))
    const appData = join(root, 'AppData', 'Roaming')
    const localAppData = join(root, 'AppData', 'Local')
    const userData = join(root, 'UserData')
    const temp = join(root, 'Temp')

    await Promise.all([
      mkdir(appData, { recursive: true }),
      mkdir(localAppData, { recursive: true }),
      mkdir(userData, { recursive: true }),
      mkdir(temp, { recursive: true })
    ])

    let electronApp: ElectronApplication | undefined

    try {
      electronApp = await electron.launch({
        args: ['--disable-gpu', `--user-data-dir=${userData}`, resolve(process.cwd())],
        env: isolatedEnv(root),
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
