import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { IPC_CHANNELS } from '@shared/ipc'
import type { DaidaiApi } from './api'

const api: DaidaiApi = {
  packageManagers: {
    detect: () => ipcRenderer.invoke(IPC_CHANNELS.packageManagersDetect),
    listInstalled: (provider) =>
      ipcRenderer.invoke(IPC_CHANNELS.packageManagersListInstalled, provider)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
