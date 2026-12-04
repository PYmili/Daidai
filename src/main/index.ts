import { app, shell, BrowserWindow } from 'electron'
import { join, resolve } from 'node:path'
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
import { ensureWritableDirectory, resolveUserDataDir } from './services/user-data'

// 在 app ready 前固定用户数据与会话数据目录。
// E2E/隔离环境用 DAIDAI_USER_DATA_DIR 显式覆盖；便携版优先把数据放在 exe 同级的 DaidaiData。
const defaultUserDataDir = app.getPath('userData')
const userDataResolution = resolveUserDataDir({
  overrideDir: process.env.DAIDAI_USER_DATA_DIR,
  portableDir: process.env.PORTABLE_EXECUTABLE_DIR,
  defaultDir: defaultUserDataDir
})

let userDataDir = userDataResolution.dir

// 便携 exe 可能位于 Program Files/只读介质：目录不可写时回退默认目录并继续启动。
if (userDataResolution.source === 'portable' && !ensureWritableDirectory(userDataDir)) {
  userDataDir = resolve(defaultUserDataDir)
}

// 显式覆盖与默认目录也做一次可写探测；失败时不阻断启动。
ensureWritableDirectory(userDataDir)

app.setPath('userData', userDataDir)
app.setPath('sessionData', userDataDir)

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
