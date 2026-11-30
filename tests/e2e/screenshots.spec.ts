import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { expect, test } from './fixtures'

const enabled = process.env.DAIDAI_CAPTURE_SCREENSHOTS === '1'

test.skip(!enabled, 'set DAIDAI_CAPTURE_SCREENSHOTS=1 to capture acceptance screenshots')
test.use({ realScan: true })

test('capture real-data acceptance screenshots', async ({ app, window: page }) => {
  test.setTimeout(180_000)
  const outDir = resolve('docs/reports/assets/2026-11-30-real-features')
  let redactHostname = ''
  await mkdir(outDir, { recursive: true })

  const userData = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'))
  await writeFile(
    join(userData, 'e2e-env.json'),
    JSON.stringify(
      {
        JAVA_HOME: 'C:\\Program Files\\Eclipse Adoptium\\jdk-21',
        PNPM_HOME: 'C:\\Users\\daidai\\AppData\\Local\\pnpm',
        GOPATH: 'C:\\Users\\daidai\\go',
        Path: 'C:\\Tools\\bin;C:\\Users\\daidai\\AppData\\Local\\pnpm;C:\\Users\\daidai\\go\\bin'
      },
      null,
      2
    ),
    'utf8'
  )

  async function size(width: number, height: number): Promise<void> {
    await app.evaluate(
      ({ BrowserWindow }, target) => {
        BrowserWindow.getAllWindows()[0]?.setSize(target.width, target.height)
      },
      { width, height }
    )
    await page.evaluate(
      () =>
        new Promise<void>((resolveFrame) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame()))
        })
    )
  }

  async function hash(route: string): Promise<void> {
    await page.evaluate((target: string) => {
      window.location.hash = target
    }, route)
    await page.evaluate(
      () =>
        new Promise<void>((resolveFrame) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame()))
        })
    )
  }

  async function redact(): Promise<void> {
    if (redactHostname === '') {
      return
    }

    await page.evaluate((hostname: string) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      const nodes: Text[] = []

      while (walker.nextNode()) {
        const node = walker.currentNode
        if (
          node.nodeType === Node.TEXT_NODE &&
          ((node.nodeValue ?? '').includes('C:\\Users\\') ||
            (node.nodeValue ?? '').includes(hostname))
        ) {
          nodes.push(node as Text)
        }
      }

      for (const node of nodes) {
        let value = node.nodeValue ?? ''
        value = value.replace(/C:\\Users\\[^\\\s]+/g, 'C:\\Users\\<user>')
        value = value.split(hostname).join('DAIDAI-DEV')
        node.nodeValue = value
      }
    }, redactHostname)
  }

  async function shot(name: string): Promise<void> {
    await redact()
    await page.screenshot({ path: join(outDir, `${name}.png`) })
  }

  await expect(page.getByText(/项可配置/)).toBeVisible({ timeout: 30_000 })
  redactHostname = (await page.getByText(/项可配置/).textContent())?.split(' · ')[0] ?? ''
  await size(1440, 900)
  await hash('#/')
  await shot('environment-1440')

  await page.getByRole('textbox', { name: '搜索软件' }).fill('Zig')
  await page.getByTestId('software-zig').getByRole('checkbox').click()
  await page.getByRole('button', { name: '设置 Zig' }).click()
  await shot('item-settings-1440')
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()

  await page.getByRole('button', { name: '开始安装（1）' }).click()
  await shot('install-confirm-1440')
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()

  await hash('#/mirrors')
  await expect(page.getByTestId('mirror-node')).toBeVisible({ timeout: 30_000 })
  await page.getByLabel('Node / npm 生态 镜像源').selectOption('npmmirror')
  await page.getByTestId('mirror-node').getByRole('button', { name: '应用' }).click()
  const mirrorDialog = page.getByRole('dialog')
  await mirrorDialog.getByRole('button', { name: '确认应用' }).click()
  await expect(mirrorDialog).toBeHidden()
  await expect(page.getByText(/已将 Node \/ npm 生态 切换为 npmmirror/)).toBeVisible()
  await expect(page.getByTestId('mirror-node')).toContainText('registry.npmmirror.com')
  await shot('mirrors-1440')

  await hash('#/environment')
  await page.getByRole('button', { name: '刷新' }).click()
  await expect(page.getByText('JAVA_HOME', { exact: true })).toBeVisible()
  await shot('environment-vars-1440')

  await hash('#/presets')
  await page.getByRole('button', { name: '保存当前配置' }).first().click()
  await page.getByRole('dialog').getByLabel('方案名称').fill('前端环境')
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('前端环境', { exact: true })).toBeVisible()
  await shot('presets-1440')

  await hash('#/logs')
  await expect(page.getByText(/条记录/)).toBeVisible()
  await shot('run-logs-1440')

  await hash('#/settings')
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible()
  await expect(page.getByRole('button', { name: '刷新检测' })).toBeEnabled()
  await expect(page.getByTestId('provider-scoop-status')).not.toContainText('检测中')
  await shot('settings-1440')

  await size(390, 844)
  for (const [route, name] of [
    ['#/', 'environment-390'],
    ['#/mirrors', 'mirrors-390'],
    ['#/environment', 'environment-vars-390'],
    ['#/presets', 'presets-390'],
    ['#/logs', 'run-logs-390'],
    ['#/settings', 'settings-390']
  ] as const) {
    await hash(route)
    if (route === '#/settings') {
      await expect(page.getByRole('button', { name: '刷新检测' })).toBeEnabled()
    }
    await shot(name)
  }

  await size(393, 420)
  await hash('#/')
  await page.getByRole('textbox', { name: '搜索软件' }).fill('Zig')
  await page.getByRole('button', { name: '设置 Zig' }).click()
  await shot('item-settings-393x420')
  await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()
})

test.describe('已安装软件检测验收截图', () => {
  test.use({
    realScan: false,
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

  test('capture installed software detection screenshots', async ({ app, window: page }) => {
    const outDir = resolve('docs/reports/assets/2026-11-30-installed-software-detection')
    await mkdir(outDir, { recursive: true })

    const userData = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'))
    const root = dirname(userData)
    let redactHostname = ''

    async function settle(): Promise<void> {
      await page.evaluate(
        () =>
          new Promise<void>((resolveFrame) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame()))
          })
      )
    }

    async function size(width: number, height: number): Promise<void> {
      await app.evaluate(
        ({ BrowserWindow }, target) => {
          BrowserWindow.getAllWindows()[0]?.setSize(target.width, target.height)
        },
        { width, height }
      )
      await settle()
    }

    async function hash(route: string): Promise<void> {
      await page.evaluate((target: string) => {
        window.location.hash = target
      }, route)
      await settle()
    }

    async function redact(): Promise<void> {
      if (redactHostname === '') {
        return
      }

      await page.evaluate(
        ({ hostname, tempRoot }: { hostname: string; tempRoot: string }) => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
          const nodes: Text[] = []

          while (walker.nextNode()) {
            const node = walker.currentNode
            if (node.nodeType !== Node.TEXT_NODE) {
              continue
            }

            const value = node.nodeValue ?? ''
            if (
              value.includes(tempRoot) ||
              value.includes('C:\\Users\\') ||
              value.includes(hostname)
            ) {
              nodes.push(node as Text)
            }
          }

          for (const node of nodes) {
            let value = node.nodeValue ?? ''
            value = value.split(tempRoot).join('__E2E_ROOT__')
            value = value.replace(/C:\\Users\\[^\\\s]+/g, 'C:\\Users\\<user>')
            value = value.split(hostname).join('DAIDAI-DEV')
            node.nodeValue = value
          }
        },
        { hostname: redactHostname, tempRoot: root }
      )
    }

    async function shot(name: string): Promise<void> {
      await redact()
      await page.screenshot({ path: join(outDir, `${name}.png`) })
    }

    await expect(page.getByText(/项可配置/)).toBeVisible({ timeout: 30_000 })
    redactHostname = (await page.getByText(/项可配置/).textContent())?.split(' · ')[0] ?? ''

    await size(1440, 900)
    await hash('#/')
    await page
      .getByRole('group', { name: '按安装状态筛选' })
      .getByRole('button', { name: /^已安装/ })
      .click()
    await shot('environment-1440')

    await page.getByRole('textbox', { name: '搜索软件' }).fill('Postman')
    await page.getByRole('button', { name: '设置 Postman' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /检测依据（1）/ })
      .click()
    await shot('item-settings-1440')
    await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()

    await page.getByRole('button', { name: '清除搜索' }).click()
    await size(390, 844)
    await hash('#/')
    await shot('environment-390')
  })
})
