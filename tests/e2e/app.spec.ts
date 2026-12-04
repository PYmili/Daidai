import { dirname, join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

async function waitForScan(window: Page): Promise<void> {
  await expect(window.getByText(/项可配置/)).toBeVisible({ timeout: 30_000 })
}

const ROUTES: Record<string, string> = {
  环境配置: '#/',
  镜像源: '#/mirrors',
  环境变量: '#/environment',
  配置分享: '#/presets',
  运行记录: '#/logs',
  设置: '#/settings'
}

async function navigate(page: Page, name: string): Promise<void> {
  await page.evaluate((hash: string) => {
    window.location.hash = hash
  }, ROUTES[name] ?? '#/')
}

async function searchSoftware(window: Page, value: string): Promise<void> {
  await window.getByRole('textbox', { name: '搜索软件' }).fill(value)
}

async function navigateHash(page: Page, hash: string): Promise<void> {
  await page.evaluate((target: string) => {
    window.location.hash = target
  }, hash)
}

async function enableDaidaiPreference(window: Page): Promise<void> {
  await navigate(window, '设置')
  await window.getByTestId('preference-daidai').click()
  await expect(window.getByTestId('preference-daidai')).toHaveAttribute('aria-pressed', 'true')
}

async function settle(window: Page): Promise<void> {
  await window.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
  )
}

test.describe('Daidai 真实环境功能', () => {
  test('启动后展示真实系统摘要与空选择清单', async ({ app, window }) => {
    const userDataPath = await app.evaluate(({ app: electronApp }) =>
      electronApp.getPath('userData')
    )
    expect(userDataPath).toMatch(/daidai-e2e-.*[\\/]UserData$/)

    await expect(window).toHaveTitle(/Daidai/)
    await expect(window.getByRole('heading', { name: '环境配置' })).toBeVisible()
    await expect(window.getByRole('heading', { name: '安装清单' })).toBeVisible()

    await waitForScan(window)
    await expect(window.getByText('示例本机')).toHaveCount(0)
    await expect(window.getByText('示例数据')).toHaveCount(0)

    const startButton = window.getByRole('button', { name: '开始安装（0）' })
    await expect(startButton).toBeDisabled()
    await expect(window.getByRole('button', { name: '刷新检测' })).toBeEnabled()
  })

  test('可选中未安装软件并打开安装确认', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'Zig')

    const row = window.getByTestId('software-zig')
    await expect(row).toBeVisible()

    const checkbox = row.getByRole('checkbox')
    await expect(checkbox).toBeEnabled()
    await checkbox.click()

    const startButton = window.getByRole('button', { name: '开始安装（1）' })
    await expect(startButton).toBeEnabled()
    await startButton.click()

    const dialog = window.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '确认安装' })).toBeVisible()
    await expect(dialog.getByText('Zig', { exact: true })).toBeVisible()
    await expect(dialog.getByText(/Scoop|Chocolatey/).first()).toBeVisible()
    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await expect(dialog).toBeHidden()
  })

  test('逐项设置会校验版本并保存到本地设置', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'Zig')

    await window.getByRole('button', { name: '设置 Zig' }).click()
    const dialog = window.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Zig' })).toBeVisible()

    const version = dialog.getByLabel('版本')
    await version.fill('1;calc')
    await expect(dialog.getByText(/版本只能包含/)).toBeVisible()
    await expect(dialog.getByRole('button', { name: '保存', exact: true })).toBeDisabled()

    await version.fill('0.14.0')
    await expect(dialog.getByRole('button', { name: '保存', exact: true })).toBeEnabled()
    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await expect(dialog).toBeHidden()
  })

  test('设置页显示真实底座状态与 Daidai 内置清单', async ({ window }) => {
    await waitForScan(window)
    await navigate(window, '设置')

    await expect(window.getByRole('heading', { name: '设置' })).toBeVisible()
    await expect(window.getByRole('heading', { name: '包管理底座' })).toBeVisible()
    await expect(window.getByTestId('provider-daidai-status')).toContainText(/内置 · \d+ 个清单/)
    await expect(window.getByTestId('provider-scoop-status')).toContainText(
      /已安装|未安装|检测异常|尚未检测/
    )
    await expect(window.getByTestId('provider-chocolatey-status')).toContainText(
      /已安装|未安装|检测异常|尚未检测/
    )

    const manifests = window.getByTestId('daidai-manifests')
    await expect(manifests).toContainText('7-Zip')
    await expect(manifests).toContainText('26.06')
    await expect(manifests).toContainText('CMake')
    await expect(manifests).toContainText('uv')
    await expect(manifests).toContainText('Ninja')
    await expect(manifests).toContainText('Node.js')
    await expect(manifests.locator('li')).toHaveCount(5)

    await expect(window.getByTestId('preference-auto')).toHaveAttribute('aria-pressed', 'true')
    await expect(window.getByTestId('preference-daidai')).toBeEnabled()
    await window.getByTestId('preference-daidai').click()
    await expect(window.getByTestId('preference-daidai')).toHaveAttribute('aria-pressed', 'true')
  })

  test('Daidai 偏好下逐项选择内置清单并显示安装确认', async ({ window }) => {
    await waitForScan(window)
    await enableDaidaiPreference(window)
    await navigate(window, '环境配置')
    await expect(window.getByText(/当前偏好为 Daidai/)).toBeVisible()

    await searchSoftware(window, '7-Zip')
    const row = window.getByTestId('software-7zip')
    await expect(row).toContainText('Daidai')
    await expect(row).toContainText('机器级')

    await window.getByRole('button', { name: '设置 7-Zip' }).click()
    const dialog = window.getByRole('dialog')
    await dialog.getByLabel('安装底座').selectOption('daidai')
    await expect(dialog.getByText('26.06').first()).toBeVisible()
    await expect(dialog.getByText('机器级').first()).toBeVisible()
    await expect(dialog.getByText(/由 Daidai 安装器决定/)).toBeVisible()
    await expect(dialog.getByLabel('版本')).toBeDisabled()
    await dialog.getByRole('button', { name: '保存', exact: true }).click()
    await expect(dialog).toBeHidden()

    const checkbox = row.getByRole('checkbox')
    await expect(checkbox).toBeEnabled()
    await checkbox.click()
    await window.getByRole('button', { name: '开始安装（1）' }).click()

    const confirm = window.getByRole('dialog')
    await expect(confirm.getByRole('heading', { name: '确认安装' })).toBeVisible()
    await expect(confirm).toContainText('Daidai')
    await expect(confirm).toContainText('26.06')
    await expect(confirm).toContainText('机器级')
    await confirm.getByRole('button', { name: '取消', exact: true }).click()
    await expect(confirm).toBeHidden()
  })

  test('Daidai 偏好下没有内置清单的软件显示不可用', async ({ window }) => {
    await waitForScan(window)
    await enableDaidaiPreference(window)
    await navigate(window, '环境配置')
    await searchSoftware(window, 'Zig')

    const row = window.getByTestId('software-zig')
    await expect(row).toContainText('不可用')
  })

  test('设置页读取并保存安装位置，非法路径不写入', async ({ app, window }) => {
    await waitForScan(window)
    await navigate(window, '设置')

    await expect(window.getByRole('heading', { name: '安装位置' })).toBeVisible()

    const scoopField = window.getByTestId('storage-scoopRoot')
    await expect(scoopField).toBeVisible()
    await expect(scoopField).toContainText('环境变量')

    const input = scoopField.getByLabel('Scoop 用户根目录', { exact: true })
    await input.fill('relative\\scoop')
    await scoopField.getByRole('button', { name: '应用 Scoop 用户根目录' }).click()
    await expect(scoopField.getByRole('alert')).toContainText(/绝对路径/)

    const userDataPath = await app.evaluate(({ app: electronApp }) =>
      electronApp.getPath('userData')
    )
    const target = join(dirname(userDataPath), 'Tools', 'CustomScoop')

    await input.fill(target)
    await scoopField.getByRole('button', { name: '应用 Scoop 用户根目录' }).click()
    await expect(window.getByText('已保存', { exact: true })).toBeVisible()
    await expect(scoopField).toContainText('自定义')
    await expect(input).toHaveValue(target)

    await navigate(window, '环境配置')
    await navigate(window, '设置')
    await expect(
      window.getByTestId('storage-scoopRoot').getByLabel('Scoop 用户根目录', { exact: true })
    ).toHaveValue(target)
  })

  test('镜像源在临时用户目录中写入并恢复', async ({ window }) => {
    await navigate(window, '镜像源')
    await expect(window.getByRole('heading', { name: '镜像源' })).toBeVisible()
    await expect(window.getByTestId('mirror-node')).toBeVisible({ timeout: 30_000 })

    const row = window.getByTestId('mirror-node')
    await window.getByLabel('Node / npm 生态 镜像源').selectOption('npmmirror')
    await row.getByRole('button', { name: '应用' }).click()

    const dialog = window.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '应用镜像源' })).toBeVisible()
    await dialog.getByRole('button', { name: '确认应用' }).click()
    await expect(window.getByText(/已将 Node \/ npm 生态 切换为 npmmirror/)).toBeVisible()
    await expect(row).toContainText('registry.npmmirror.com')

    await row.getByRole('button', { name: '恢复官方源' }).click()
    await expect(window.getByText(/已恢复 Node \/ npm 生态 官方源/)).toBeVisible()
    await expect(row).toContainText('registry.npmjs.org')
  })

  test('环境变量新增/删除并写入运行记录', async ({ window }) => {
    await navigate(window, '环境变量')
    await expect(window.getByRole('heading', { name: '环境变量' })).toBeVisible()
    await expect(window.getByRole('heading', { name: '用户 PATH' })).toBeVisible()

    await window.getByRole('button', { name: '新建变量' }).click()
    const dialog = window.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '新建环境变量' })).toBeVisible()
    await dialog.getByLabel('名称').fill('DAIDAI_E2E_VAR')
    await dialog.getByLabel('值').fill('hello')
    await dialog.getByRole('button', { name: '保存', exact: true }).click()
    await expect(window.getByText('DAIDAI_E2E_VAR', { exact: true })).toBeVisible()

    await window.getByRole('button', { name: '删除 DAIDAI_E2E_VAR' }).click()
    const confirm = window.getByRole('dialog')
    await expect(confirm.getByRole('heading', { name: '删除环境变量' })).toBeVisible()
    await confirm.getByRole('button', { name: '确认删除' }).click()
    await expect(window.getByText('DAIDAI_E2E_VAR', { exact: true })).toHaveCount(0)

    await navigate(window, '运行记录')
    await expect(window.getByRole('heading', { name: '运行记录' })).toBeVisible()
    await expect(window.getByText('设置环境变量 DAIDAI_E2E_VAR')).toBeVisible()
    await expect(window.getByText('删除环境变量 DAIDAI_E2E_VAR')).toBeVisible()
  })

  test('配置方案可保存、应用与删除', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'Zig')
    await window.getByTestId('software-zig').getByRole('checkbox').click()

    await navigate(window, '配置分享')
    await expect(window.getByRole('heading', { name: '配置分享' })).toBeVisible()

    await window.getByRole('button', { name: '保存当前配置' }).first().click()
    const dialog = window.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '保存当前配置' })).toBeVisible()
    await dialog.getByLabel('方案名称').fill('E2E 方案')
    await dialog.getByRole('button', { name: '保存', exact: true }).click()

    await expect(window.getByText('E2E 方案', { exact: true })).toBeVisible()
    await window.getByRole('button', { name: '应用' }).first().click()
    await expect(window.getByText(/已载入 1 项，尚未写入系统/).first()).toBeVisible()

    await window.getByRole('button', { name: '删除' }).first().click()
    const confirm = window.getByRole('dialog')
    await expect(confirm.getByRole('heading', { name: '删除配置方案' })).toBeVisible()
    await confirm.getByRole('button', { name: '确认删除' }).click()
    await expect(window.getByText('E2E 方案', { exact: true })).toHaveCount(0)
  })

  test('390 宽度无横向滚动，矮视口弹窗可滚动', async ({ app, window }) => {
    await waitForScan(window)

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]
      win?.setSize(390, 844)
    })

    const routes = ['#/', '#/mirrors', '#/environment', '#/presets', '#/logs', '#/settings']

    for (const route of routes) {
      await navigateHash(window, route)
      await settle(window)

      const diagnostics = await window.evaluate(() => {
        const main = document.querySelector('main')
        if (main === null) {
          return {
            overflow: true,
            offenders: [] as string[]
          }
        }

        const overflows =
          main.scrollWidth > main.clientWidth + 1 ||
          document.documentElement.scrollWidth > document.documentElement.clientWidth + 1

        const mainRight = main.getBoundingClientRect().right
        const describe = (element: HTMLElement): string => {
          const rect = element.getBoundingClientRect()
          return `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 70)} w=${Math.round(rect.width)} right=${Math.round(rect.right)} sw=${element.scrollWidth} cw=${element.clientWidth}`
        }
        const offenders = [
          ...new Set([
            ...[...main.querySelectorAll<HTMLElement>('*')]
              .filter((element) => {
                const rect = element.getBoundingClientRect()
                return rect.width > 0 && rect.right > mainRight + 1
              })
              .map(describe),
            ...[...main.querySelectorAll<HTMLElement>('*')]
              .filter((element) => element.scrollWidth > element.clientWidth + 1)
              .map(describe)
          ])
        ].slice(0, 10)

        const summary = `main sw=${main.scrollWidth} cw=${main.clientWidth} doc sw=${document.documentElement.scrollWidth} cw=${document.documentElement.clientWidth} body sw=${document.body.scrollWidth} cw=${document.body.clientWidth}`

        return { overflow: overflows, offenders: [summary, ...offenders] }
      })

      expect(
        diagnostics.overflow,
        `route ${route} should not overflow horizontally: ${diagnostics.offenders.join(' | ')}`
      ).toBe(false)
    }

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]
      win?.setSize(393, 420)
    })

    await navigateHash(window, '#/')
    await settle(window)
    await searchSoftware(window, 'Zig')
    await window.getByRole('button', { name: '设置 Zig' }).click()

    const dialog = window.getByRole('dialog')
    await expect(dialog).toBeVisible()

    const metrics = await dialog.evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight
    }))
    expect(metrics.scrollHeight).toBeGreaterThanOrEqual(metrics.clientHeight)

    if (metrics.scrollHeight > metrics.clientHeight) {
      const scrolled = await dialog.evaluate((element) => {
        element.scrollTop = element.scrollHeight
        return element.scrollTop
      })
      expect(scrolled).toBeGreaterThan(0)
    }
  })
})

test.describe('已安装软件多来源检测', () => {
  test.use({
    detection: {
      uninstall: [
        {
          displayName: 'Postman',
          displayVersion: '11.0.0',
          publisher: 'Postman, Inc.',
          installLocation: '__E2E_ROOT__\\Fake\\Postman'
        }
      ],
      appPaths: [{ executableName: 'Cursor.exe', path: '__E2E_ROOT__\\Fake\\Cursor\\Cursor.exe' }],
      startMenu: [
        {
          name: 'MySQL 8.0 Command Line Client',
          target: '__E2E_ROOT__\\Fake\\MySQL\\mysql.exe'
        }
      ]
    }
  })

  test('卸载注册表命中的 GUI 软件显示已安装、版本与检测依据', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'Postman')

    const row = window.getByTestId('software-postman')
    await expect(row).toContainText('已安装')
    await expect(row).toContainText('11.0.0')
    await expect(row.getByRole('checkbox')).toBeDisabled()

    await window.getByRole('button', { name: '设置 Postman' }).click()
    const dialog = window.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Postman' })).toBeVisible()

    const evidenceButton = dialog.getByRole('button', { name: /检测依据（1）/ })
    await expect(evidenceButton).toBeVisible()
    await evidenceButton.click()

    const panel = dialog.getByRole('region')
    await expect(panel).toContainText('系统安装')
    await expect(panel).toContainText('Postman')
    await expect(panel).toContainText('11.0.0')

    // 未托管：没有包管理器记录，不提供应用内升级/卸载。
    await expect(dialog.getByRole('button', { name: '升级', exact: true })).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: '卸载', exact: true })).toHaveCount(0)
  })

  test('App Paths 命中的 GUI 软件显示对应来源', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'Cursor')

    const row = window.getByTestId('software-cursor')
    await expect(row).toContainText('已安装 · App Paths')
    await expect(row.getByRole('checkbox')).toBeDisabled()
  })

  test('开始菜单命中的 GUI 软件显示对应来源', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'MySQL')

    const row = window.getByTestId('software-mysql')
    await expect(row).toContainText('已安装 · 开始菜单')
    await expect(row.getByRole('checkbox')).toBeDisabled()
  })

  test('390 宽度下多来源已安装行无横向滚动', async ({ app, window }) => {
    await waitForScan(window)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setSize(390, 844)
    })
    await window.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        })
    )

    expect(
      await window.evaluate(() => {
        const main = document.querySelector('main')
        return (
          main !== null &&
          (main.scrollWidth > main.clientWidth + 1 ||
            document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
        )
      })
    ).toBe(false)
    await expect(window.getByTestId('software-postman')).toBeVisible()
  })
})

test.describe('Microsoft Store / Appx 检测', () => {
  test.use({
    detection: {
      appx: [
        {
          name: 'Microsoft.WindowsTerminal',
          version: '1.21.2911.0',
          installLocation: '__E2E_ROOT__\\Fake\\WindowsApps\\Microsoft.WindowsTerminal',
          publisher: 'CN=Microsoft Corporation',
          publisherDisplayName: 'Microsoft Corporation',
          packageFullName: 'Microsoft.WindowsTerminal_1.21.2911.0_x64__8wekyb3d8bbwe'
        }
      ]
    }
  })

  test('Appx 命中的软件显示 Store 来源、版本与包名', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'Windows Terminal')

    const row = window.getByTestId('software-windows-terminal')
    await expect(row).toContainText('已安装 · Microsoft Store / Appx')
    await expect(row).toContainText('1.21.2911.0')
    await expect(row.getByRole('checkbox')).toBeDisabled()

    await window.getByRole('button', { name: '设置 Windows Terminal' }).click()
    const dialog = window.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Windows Terminal' })).toBeVisible()

    const evidenceButton = dialog.getByRole('button', { name: /检测依据（1）/ })
    await expect(evidenceButton).toBeVisible()
    await evidenceButton.click()

    const panel = dialog.getByRole('region')
    await expect(panel).toContainText('Microsoft Store / Appx')
    await expect(panel).toContainText('Microsoft.WindowsTerminal')
    await expect(panel).toContainText('1.21.2911.0')
  })
})

test.describe('便携版 / 绿色版手动标记', () => {
  test('可手动标记、重载后保留并取消', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'Zig')

    const row = window.getByTestId('software-zig')
    await expect(row).toContainText('未安装')
    await expect(row.getByRole('checkbox')).toBeEnabled()

    await window.getByRole('button', { name: '设置 Zig' }).click()
    const dialog = window.getByRole('dialog')
    await expect(dialog.getByText('便携版 / 绿色版')).toBeVisible()

    await dialog.getByRole('button', { name: '标记为已安装' }).click()
    await expect(dialog.getByText('已手动标记', { exact: true })).toBeVisible()
    await expect(dialog.getByRole('button', { name: '取消手动标记' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: '升级', exact: true })).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: '卸载', exact: true })).toHaveCount(0)

    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(row).toContainText('已安装 · 手动标记')
    await expect(row.getByRole('checkbox')).toBeDisabled()

    await window.reload()
    await waitForScan(window)
    await searchSoftware(window, 'Zig')

    const reloadedRow = window.getByTestId('software-zig')
    await expect(reloadedRow).toContainText('已安装 · 手动标记')
    await expect(reloadedRow.getByRole('checkbox')).toBeDisabled()

    await window.getByRole('button', { name: '设置 Zig' }).click()
    const reopened = window.getByRole('dialog')
    await reopened.getByRole('button', { name: '取消手动标记' }).click()
    await expect(reopened.getByRole('button', { name: '标记为已安装' })).toBeVisible()
    await reopened.getByRole('button', { name: '取消', exact: true }).click()
    await expect(reloadedRow).toContainText('未安装')
    await expect(reloadedRow.getByRole('checkbox')).toBeEnabled()
  })
})

test.describe('MySQL Workbench 不误报 MySQL', () => {
  test.use({
    detection: {
      uninstall: [
        {
          displayName: 'MySQL Workbench 8.0 CE',
          displayVersion: '8.0.36',
          publisher: 'Oracle Corporation',
          installLocation: '__E2E_ROOT__\\Fake\\MySQLWorkbench'
        }
      ]
    }
  })

  test('只点亮 MySQL Workbench，MySQL 仍显示未安装且可选中', async ({ window }) => {
    await waitForScan(window)
    await searchSoftware(window, 'MySQL')

    const workbench = window.getByTestId('software-mysql-workbench')
    await expect(workbench).toContainText('已安装')
    await expect(workbench).toContainText('8.0.36')
    await expect(workbench.getByRole('checkbox')).toBeDisabled()

    const mysql = window.getByTestId('software-mysql')
    await expect(mysql).toContainText('未安装')
    await expect(mysql.getByRole('checkbox')).toBeEnabled()
  })
})
