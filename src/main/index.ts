import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerDialogIpcHandlers } from './ipc/dialog'
import { registerEnvIpcHandlers } from './ipc/env'
import { registerLogIpcHandlers } from './ipc/logs'
import { registerMirrorIpcHandlers } from './ipc/mirrors'
import { registerPackageManagerIpcHandlers } from './ipc/package-managers'
import { registerPackageJobIpcHandlers } from './ipc/packages'
import { registerPresetIpcHandlers } from './ipc/presets'
import { registerSystemIpcHandlers } from './ipc/system'

// E2E/隔离环境专用：在 app ready 前把用户数据与会话数据固定到临时目录。
const isolatedUserDataDir = process.env.DAIDAI_USER_DATA_DIR

if (isolatedUserDataDir !== undefined && isolatedUserDataDir !== '') {
  app.setPath('userData', isolatedUserDataDir)
  app.setPath('sessionData', isolatedUserDataDir)
}

function createWindow(): void {
  // E2E 需要在 390px 宽度验证响应式布局；生产窗口仍保持 1080 最小宽度。
  const allowNarrowWindow = process.env.DAIDAI_ALLOW_NARROW_WINDOW === '1'

  const mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: allowNarrowWindow ? 320 : 1080,
    minHeight: allowNarrowWindow ? 480 : 720,
    show: false,
    autoHideMenuBar: true,
    title: 'Daidai',
    backgroundColor: '#171719',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.pymili.daidai')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerSystemIpcHandlers()
  registerPackageManagerIpcHandlers()
  registerPackageJobIpcHandlers()
  registerMirrorIpcHandlers()
  registerEnvIpcHandlers()
  registerPresetIpcHandlers()
  registerLogIpcHandlers()
  registerDialogIpcHandlers()

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
