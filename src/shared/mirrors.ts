export const MIRROR_TARGET_IDS = ['node', 'pip', 'cargo', 'go'] as const

export type MirrorTargetId = (typeof MIRROR_TARGET_IDS)[number]

export interface MirrorOption {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly note?: string
}

export interface MirrorTargetDefinition {
  readonly id: MirrorTargetId
  readonly label: string
  readonly description: string
  readonly pathLabel: string
  readonly officialOptionId: string
  readonly options: readonly MirrorOption[]
}

export interface MirrorTargetState {
  readonly target: MirrorTargetDefinition
  readonly configPath: string
  readonly configExists: boolean
  readonly currentValue: string | null
  readonly activeOptionId: string | null
  readonly error: string | null
}

export interface MirrorApplyRequest {
  readonly targetId: MirrorTargetId
  readonly optionId: string
}

export interface MirrorResetRequest {
  readonly targetId: MirrorTargetId
}

export interface MirrorActionResult {
  readonly targetId: MirrorTargetId
  readonly optionId: string
  readonly configPath: string
  readonly backupPath: string | null
  readonly message: string
}

export const MIRROR_TARGETS: readonly MirrorTargetDefinition[] = [
  {
    id: 'node',
    label: 'Node / npm 生态',
    description: '写入用户级 .npmrc；npm、pnpm 与 Yarn 会读取同一个 registry。',
    pathLabel: '%USERPROFILE%\\.npmrc',
    officialOptionId: 'official',
    options: [
      {
        id: 'official',
        label: '官方源',
        value: 'https://registry.npmjs.org/',
        note: 'npm 官方 registry'
      },
      {
        id: 'npmmirror',
        label: 'npmmirror',
        value: 'https://registry.npmmirror.com/',
        note: '阿里云维护的国内镜像'
      },
      {
        id: 'tencent',
        label: '腾讯云',
        value: 'https://mirrors.cloud.tencent.com/npm/',
        note: '腾讯云镜像'
      },
      {
        id: 'huawei',
        label: '华为云',
        value: 'https://repo.huaweicloud.com/repository/npm/',
        note: '华为云镜像'
      }
    ]
  },
  {
    id: 'pip',
    label: 'Python / pip',
    description: '写入用户级 pip.ini 的 index-url；只影响 pip，不改系统 Python。',
    pathLabel: '%APPDATA%\\pip\\pip.ini',
    officialOptionId: 'official',
    options: [
      {
        id: 'official',
        label: '官方源',
        value: 'https://pypi.org/simple',
        note: 'PyPI 官方索引'
      },
      {
        id: 'tuna',
        label: '清华 TUNA',
        value: 'https://pypi.tuna.tsinghua.edu.cn/simple',
        note: '清华镜像'
      },
      {
        id: 'ustc',
        label: '中科大 USTC',
        value: 'https://mirrors.ustc.edu.cn/pypi/simple',
        note: '中科大镜像'
      },
      {
        id: 'aliyun',
        label: '阿里云',
        value: 'https://mirrors.aliyun.com/pypi/simple/',
        note: '阿里云镜像'
      },
      {
        id: 'huawei',
        label: '华为云',
        value: 'https://repo.huaweicloud.com/repository/pypi/simple',
        note: '华为云镜像'
      }
    ]
  },
  {
    id: 'cargo',
    label: 'Rust / Cargo',
    description: '在 config.toml 写入带标记的 source 替换块；发现块外自定义 source 时拒绝覆盖。',
    pathLabel: '%USERPROFILE%\\.cargo\\config.toml',
    officialOptionId: 'official',
    options: [
      {
        id: 'official',
        label: '官方源',
        value: '',
        note: '移除 Daidai 管理块，恢复 crates.io'
      },
      {
        id: 'tuna',
        label: '清华 TUNA',
        value: 'sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/',
        note: 'sparse 协议'
      },
      {
        id: 'ustc',
        label: '中科大 USTC',
        value: 'sparse+https://mirrors.ustc.edu.cn/crates.io-index/',
        note: 'sparse 协议'
      },
      {
        id: 'rsproxy',
        label: 'RsProxy',
        value: 'sparse+https://rsproxy.cn/index/',
        note: '字节跳动维护的 Rust 镜像'
      }
    ]
  },
  {
    id: 'go',
    label: 'Go / GOPROXY',
    description: '优先通过 go env -w 写入；未检测到 Go 时写入用户级 go/env。',
    pathLabel: '%APPDATA%\\go\\env',
    officialOptionId: 'official',
    options: [
      {
        id: 'official',
        label: '官方源',
        value: 'https://proxy.golang.org,direct',
        note: 'Go 官方代理'
      },
      {
        id: 'goproxy-cn',
        label: 'goproxy.cn',
        value: 'https://goproxy.cn,direct',
        note: '七牛云维护'
      },
      {
        id: 'goproxy-io',
        label: 'goproxy.io',
        value: 'https://goproxy.io,direct',
        note: '社区镜像'
      },
      {
        id: 'aliyun',
        label: '阿里云',
        value: 'https://mirrors.aliyun.com/goproxy/,direct',
        note: '阿里云镜像'
      },
      {
        id: 'ustc',
        label: '中科大 USTC',
        value: 'https://mirrors.ustc.edu.cn/goproxy/,direct',
        note: '中科大镜像'
      }
    ]
  }
]

const TARGET_BY_ID = new Map(MIRROR_TARGETS.map((target) => [target.id, target]))

export function isMirrorTargetId(value: unknown): value is MirrorTargetId {
  return typeof value === 'string' && TARGET_BY_ID.has(value as MirrorTargetId)
}

export function findMirrorTarget(targetId: MirrorTargetId): MirrorTargetDefinition {
  const target = TARGET_BY_ID.get(targetId)

  if (target === undefined) {
    throw new Error(`未知的镜像目标：${targetId}`)
  }

  return target
}

export function findMirrorOption(
  target: MirrorTargetDefinition,
  optionId: string
): MirrorOption | undefined {
  return target.options.find((option) => option.id === optionId)
}

export function activeOptionId(
  target: MirrorTargetDefinition,
  currentValue: string | null
): string | null {
  if (currentValue === null) {
    return null
  }

  const normalized = currentValue.trim()
  const match = target.options.find((option) => option.value.trim() === normalized)

  return match?.id ?? null
}
