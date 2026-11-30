import { expect, test } from './fixtures'

test.describe('Daidai Electron 外壳', () => {
  test('启动后展示环境配置与安装清单', async ({ app, window }) => {
    const userDataPath = await app.evaluate(({ app: electronApp }) =>
      electronApp.getPath('userData')
    )
    expect(userDataPath).toMatch(/daidai-e2e-.*[\\/]UserData$/)

    await expect(window).toHaveTitle(/Daidai/)
    await expect(window.getByRole('heading', { name: '环境配置' })).toBeVisible()
    await expect(window.getByRole('heading', { name: '安装清单' })).toBeVisible()

    const startButton = window.getByRole('button', { name: '开始配置（4）' })
    await expect(startButton).toBeEnabled()
    await startButton.click()

    const dialog = window.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading', { name: '配置预览' })).toBeVisible()
    await dialog.getByRole('button', { name: '关闭', exact: true }).click()
    await expect(dialog).toBeHidden()
  })

  test('设置页显示三个底座并检测内置 Daidai', async ({ window }) => {
    await window.getByRole('link', { name: '设置' }).click()

    await expect(window.getByRole('heading', { name: '设置' })).toBeVisible()
    await expect(window.getByRole('heading', { name: '包管理底座' })).toBeVisible()
    await expect(window.getByTestId('provider-daidai-status')).toHaveText('内置')
    await expect(window.getByTestId('provider-scoop-status')).toHaveText(/已安装|未安装|检测异常/)
    await expect(window.getByTestId('provider-chocolatey-status')).toHaveText(
      /已安装|未安装|检测异常/
    )
  })

  test('强制 Scoop 时缺少包的已选项会禁用开始配置', async ({ window }) => {
    await window.getByRole('link', { name: '设置' }).click()
    await window.getByTestId('preference-scoop').click()
    await window.getByRole('link', { name: '环境配置' }).click()

    await expect(window.getByRole('button', { name: '开始配置（4）' })).toBeDisabled()
    await expect(window.getByText(/当前底座下有 1 个已选软件不可用/).first()).toBeVisible()
  })

  test('强制 Daidai 时机器级软件显示管理员锁', async ({ window }) => {
    await window.getByRole('link', { name: '设置' }).click()
    await window.getByTestId('preference-daidai').click()
    await window.getByRole('link', { name: '环境配置' }).click()

    await expect(window.getByRole('button', { name: '开始配置（4）' })).toBeEnabled()
    await expect(window.getByTestId('software-postgresql')).toContainText('需要管理员权限')
    await expect(window.getByTestId('software-pnpm')).not.toContainText('需要管理员权限')
  })
})
