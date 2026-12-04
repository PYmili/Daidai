import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { IPC_CHANNELS } from '@shared/ipc'
import type { InstallProgressEvent } from '@shared/install-job'
import type { DaidaiApi } from './api'

const api: DaidaiApi = {
  system: {
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.systemGetInfo)
  },
  environment: {
    scan: () => ipcRenderer.invoke(IPC_CHANNELS.environmentScan)
  },
  daidai: {
    listManifests: () => ipcRenderer.invoke(IPC_CHANNELS.daidaiListManifests)
  },
  manual: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.manualGet),
    set: (itemId, installed) => ipcRenderer.invoke(IPC_CHANNELS.manualSet, { itemId, installed })
  },
  packageManagers: {
    detect: () => ipcRenderer.invoke(IPC_CHANNELS.packageManagersDetect),
    listInstalled: (provider) =>
      ipcRenderer.invoke(IPC_CHANNELS.packageManagersListInstalled, provider),
    bootstrap: (request) => ipcRenderer.invoke(IPC_CHANNELS.packagesBootstrap, request),
    install: (request) => ipcRenderer.invoke(IPC_CHANNELS.packagesInstall, request),
    uninstall: (request) => ipcRenderer.invoke(IPC_CHANNELS.packagesUninstall, request),
    upgrade: (request) => ipcRenderer.invoke(IPC_CHANNELS.packagesUpgrade, request),
    cancel: (request) => ipcRenderer.invoke(IPC_CHANNELS.packagesCancel, request),
    onProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: InstallProgressEvent): void => {
        listener(payload)
      }

      ipcRenderer.on(IPC_CHANNELS.packagesProgress, handler)

      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.packagesProgress, handler)
      }
    }
  },
  storagePaths: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.storagePathsGet),
    set: (update) => ipcRenderer.invoke(IPC_CHANNELS.storagePathsSet, update),
    reset: () => ipcRenderer.invoke(IPC_CHANNELS.storagePathsReset)
  },
  mirrors: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.mirrorsList),
    apply: (request) => ipcRenderer.invoke(IPC_CHANNELS.mirrorsApply, request),
    reset: (request) => ipcRenderer.invoke(IPC_CHANNELS.mirrorsReset, request)
  },
  env: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.envList),
    set: (request) => ipcRenderer.invoke(IPC_CHANNELS.envSet, request),
    delete: (request) => ipcRenderer.invoke(IPC_CHANNELS.envDelete, request),
    addPath: (request) => ipcRenderer.invoke(IPC_CHANNELS.envAddPath, request),
    removePath: (request) => ipcRenderer.invoke(IPC_CHANNELS.envRemovePath, request),
    selectDirectory: () => ipcRenderer.invoke(IPC_CHANNELS.dialogSelectDirectory)
  },
  presets: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.presetsList),
    create: (request) => ipcRenderer.invoke(IPC_CHANNELS.presetsCreate, request),
    delete: (request) => ipcRenderer.invoke(IPC_CHANNELS.presetsDelete, request),
    exportPreset: (request) => ipcRenderer.invoke(IPC_CHANNELS.presetsExport, request),
    importPreset: () => ipcRenderer.invoke(IPC_CHANNELS.presetsImport)
  },
  logs: {
    list: (query) => ipcRenderer.invoke(IPC_CHANNELS.logsList, query),
    clear: () => ipcRenderer.invoke(IPC_CHANNELS.logsClear)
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
