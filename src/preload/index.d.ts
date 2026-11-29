import type { ElectronAPI } from '@electron-toolkit/preload'
import type { DaidaiApi } from './api'

declare global {
  interface Window {
    electron: ElectronAPI
    api: DaidaiApi
  }
}

export {}
