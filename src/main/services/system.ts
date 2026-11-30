import os from 'node:os'
import type { SystemInfo } from '@shared/system'

export function getSystemInfo(daidaiVersion: string, userDataPath: string): SystemInfo {
  return {
    hostname: os.hostname(),
    osName: os.version(),
    osVersion: os.release(),
    arch: os.arch(),
    platform: process.platform,
    daidaiVersion,
    userDataPath
  }
}
