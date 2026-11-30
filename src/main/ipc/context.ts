import { app } from 'electron'
import type { PackageManagerDetectionContext } from '../services/package-managers'
import { getDaidaiStorePath } from '../services/package-managers/daidai'

export function detectionContext(): PackageManagerDetectionContext {
  const userDataPath = app.getPath('userData')

  return {
    daidaiVersion: app.getVersion(),
    daidaiStorePath: getDaidaiStorePath(userDataPath),
    daidaiUserDataPath: userDataPath
  }
}

export function userDataPath(): string {
  return app.getPath('userData')
}
