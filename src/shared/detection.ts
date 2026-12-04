import type { SoftwareItem } from './catalog'
import type { DetectionEvidence, InstalledSource } from './environment-scan'
import { packageProviderLabel, type PackageProviderId } from './package-managers'

/**
 * 单个软件目录项的检测规则。
 *
 * 规则只描述“如何从系统只读信息里找到它”，不包含安装命令或用户输入。
 * 未列出的条目只保留 probe/executable 匹配，不按 `item.name` 做卸载项/快捷方式名称回退，
 * 避免 DB Browser for SQLite、Git Extensions 等同类工具被共享 token 误判。
 */
export interface DetectionRule {
  /** 可执行文件名（含扩展名），用于 App Paths、开始菜单目标与已知路径关联。 */
  readonly executables?: readonly string[]
  /** 只使用 item.probe 做 PATH 探测，不把 probe 推导出的 exe 用于 App Paths/开始菜单。 */
  readonly probeOnly?: boolean
  /** 卸载注册表 DisplayName 的完整别名；未配置时不做名称匹配。 */
  readonly uninstallNames?: readonly string[]
  /** 必须排除的 DisplayName 片段，优先于 uninstallNames。 */
  readonly uninstallExcludes?: readonly string[]
  /** 短名/通用名必须匹配的发行商；空数组表示不强制。 */
  readonly publishers?: readonly string[]
  /** 开始菜单快捷方式名别名；未配置时只按目标可执行文件匹配。 */
  readonly shortcutNames?: readonly string[]
  /** 环境变量展开后的精确文件路径。 */
  readonly knownPaths?: readonly string[]
  /** Appx/MSIX 包名精确匹配（大小写不敏感）。 */
  readonly appxNames?: readonly string[]
  /** Appx/MSIX 包名前缀匹配（大小写不敏感），用于带版本号的包名。 */
  readonly appxPrefixes?: readonly string[]
}

export interface ResolvedDetectionRule {
  readonly executables: readonly string[]
  readonly uninstallNames: readonly string[]
  readonly uninstallExcludes: readonly string[]
  readonly publishers: readonly string[]
  readonly shortcutNames: readonly string[]
  readonly knownPaths: readonly string[]
  readonly appxNames: readonly string[]
  readonly appxPrefixes: readonly string[]
}

const WINDOWS_APPS = String.raw
const DETECTION_RULE_BY_ITEM: Readonly<Record<string, DetectionRule>> = {
  vscode: {
    executables: ['code.exe', 'code.cmd'],
    uninstallNames: ['visual studio code'],
    uninstallExcludes: ['insiders'],
    publishers: ['microsoft'],
    // 只按目标 exe 识别，避免 “Visual Studio Code Insiders” 快捷方式误命中稳定版。
    shortcutNames: [],
    knownPaths: [
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe`,
      WINDOWS_APPS`%ProgramFiles%\Microsoft VS Code\Code.exe`
    ],
    // 只证明存在；Appx 包名不能证明是 Microsoft Store 渠道。
    appxNames: ['Microsoft.VisualStudioCode']
  },
  cursor: {
    executables: ['cursor.exe'],
    uninstallNames: ['cursor'],
    publishers: ['anysphere'],
    knownPaths: [
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\cursor\Cursor.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\Cursor\Cursor.exe`
    ]
  },
  notepadpp: {
    executables: ['notepad++.exe'],
    uninstallNames: ['notepad'],
    uninstallExcludes: ['windows notepad'],
    publishers: ['notepad++', 'don ho'],
    // “Notepad++” 与 “Notepad” 规范化后相同，只按 notepad++.exe 目标识别。
    shortcutNames: [],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\Notepad++\notepad++.exe`,
      WINDOWS_APPS`%ProgramFiles(x86)%\Notepad++\notepad++.exe`
    ]
  },
  'jetbrains-toolbox': {
    executables: ['jetbrains-toolbox.exe'],
    uninstallNames: ['jetbrains toolbox'],
    publishers: ['jetbrains'],
    shortcutNames: ['jetbrains toolbox'],
    knownPaths: [WINDOWS_APPS`%LOCALAPPDATA%\JetBrains\Toolbox\bin\jetbrains-toolbox.exe`]
  },
  'sublime-text': {
    executables: ['sublime_text.exe'],
    uninstallNames: ['sublime text'],
    publishers: ['sublime hq'],
    shortcutNames: ['sublime text'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\Sublime Text\sublime_text.exe`,
      WINDOWS_APPS`%ProgramFiles%\Sublime Text 3\sublime_text.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\Sublime Text\sublime_text.exe`
    ]
  },
  'windows-terminal': {
    executables: ['wt.exe'],
    uninstallNames: ['windows terminal'],
    publishers: ['microsoft'],
    shortcutNames: ['windows terminal'],
    knownPaths: [WINDOWS_APPS`%LOCALAPPDATA%\Microsoft\WindowsApps\wt.exe`],
    appxNames: ['Microsoft.WindowsTerminal']
  },
  powershell: {
    executables: ['pwsh.exe'],
    uninstallNames: ['powershell 7'],
    uninstallExcludes: ['windows powershell'],
    publishers: ['microsoft'],
    // “Windows PowerShell” 的快捷方式目标不是 pwsh.exe，不能按名字回退。
    shortcutNames: [],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\PowerShell\7\pwsh.exe`],
    appxNames: ['Microsoft.PowerShell']
  },
  'docker-desktop': {
    executables: ['docker.exe', 'docker desktop.exe'],
    uninstallNames: ['docker desktop'],
    publishers: ['docker'],
    shortcutNames: ['docker desktop'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\Docker\Docker\Docker Desktop.exe`]
  },
  'podman-desktop': {
    executables: ['podman.exe', 'podman desktop.exe'],
    uninstallNames: ['podman desktop'],
    publishers: ['red hat'],
    shortcutNames: ['podman desktop'],
    knownPaths: [WINDOWS_APPS`%LOCALAPPDATA%\Programs\Podman Desktop\Podman Desktop.exe`]
  },
  mysql: {
    executables: ['mysql.exe', 'mysqld.exe'],
    uninstallNames: ['mysql server'],
    uninstallExcludes: ['mysql shell', 'mysql installer', 'mysql workbench', 'mysql router'],
    publishers: ['oracle'],
    // 只按 mysql.exe 目标识别，避免 MySQL Installer/Workbench 快捷方式误命中。
    shortcutNames: []
  },
  mongodb: {
    executables: ['mongod.exe', 'mongosh.exe'],
    // 官方 MSI 的 DisplayName 形如 "MongoDB 4.2.8 2008R2Plus SSL (64 bit)"。
    uninstallNames: ['mongodb'],
    uninstallExcludes: [
      'mongodb compass',
      'mongodb shell',
      'mongodb tools',
      'mongodb database tools',
      'mongodb atlas'
    ],
    publishers: ['mongodb'],
    // 只按 mongod/mongosh 目标识别，避免 MongoDB Compass 快捷方式误命中。
    shortcutNames: []
  },
  postgresql: {
    executables: ['psql.exe'],
    uninstallNames: ['postgresql'],
    uninstallExcludes: [
      'postgresql odbc',
      'postgresql unicode',
      'postgresql ansi',
      'postgresql jdbc',
      'psqlodbc'
    ],
    publishers: ['postgresql'],
    shortcutNames: ['sql shell', 'postgresql']
  },
  redis: {
    executables: ['redis-server.exe', 'redis-cli.exe'],
    // 常见 Redis-x64 MSI 的 DisplayName 就是 Redis，且默认不写 PATH。
    uninstallNames: ['redis'],
    uninstallExcludes: ['redis insight', 'redisinsight', 'redis desktop manager'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\Redis\redis-server.exe`]
  },
  dbeaver: {
    executables: ['dbeaver.exe'],
    uninstallNames: ['dbeaver'],
    publishers: ['dbeaver'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\DBeaver\dbeaver.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\DBeaver\dbeaver.exe`
    ]
  },
  pgadmin: {
    executables: ['pgadmin4.exe', 'pgadmin.exe'],
    uninstallNames: ['pgadmin'],
    publishers: ['pgadmin', 'postgresql'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\pgAdmin 4\runtime\pgAdmin4.exe`]
  },
  'mysql-workbench': {
    executables: ['mysqlworkbench.exe'],
    uninstallNames: ['mysql workbench'],
    publishers: ['oracle'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\MySQL\MySQL Workbench 8.0 CE\MySQLWorkbench.exe`]
  },
  'mongodb-compass': {
    executables: ['mongodbcompass.exe'],
    uninstallNames: ['mongodb compass'],
    publishers: ['mongodb'],
    knownPaths: [
      WINDOWS_APPS`%LOCALAPPDATA%\MongoDBCompass\MongoDBCompass.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\MongoDB Compass\MongoDBCompass.exe`
    ]
  },
  postman: {
    executables: ['postman.exe'],
    uninstallNames: ['postman'],
    publishers: ['postman'],
    knownPaths: [WINDOWS_APPS`%LOCALAPPDATA%\Postman\Postman.exe`]
  },
  insomnia: {
    executables: ['insomnia.exe'],
    uninstallNames: ['insomnia'],
    publishers: ['insomnia', 'kong'],
    knownPaths: [
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\Insomnia\Insomnia.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\Insomnia\Insomnia.exe`
    ]
  },
  bruno: {
    executables: ['bruno.exe'],
    uninstallNames: ['bruno'],
    publishers: ['bruno', 'usebruno'],
    knownPaths: [WINDOWS_APPS`%LOCALAPPDATA%\Programs\bruno\Bruno.exe`]
  },
  everything: {
    executables: ['everything.exe'],
    uninstallNames: ['everything'],
    publishers: ['voidtools'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\Everything\Everything.exe`,
      WINDOWS_APPS`%ProgramFiles(x86)%\Everything\Everything.exe`
    ]
  },
  powertoys: {
    executables: ['powertoys.exe'],
    uninstallNames: ['powertoys'],
    publishers: ['microsoft'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\PowerToys\PowerToys.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\PowerToys\PowerToys.exe`
    ]
  },
  sharex: {
    executables: ['sharex.exe'],
    uninstallNames: ['sharex'],
    publishers: ['sharex'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\ShareX\ShareX.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\ShareX\ShareX.exe`
    ]
  },
  vlc: {
    executables: ['vlc.exe'],
    uninstallNames: ['vlc'],
    publishers: ['videolan'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\VideoLAN\VLC\vlc.exe`,
      WINDOWS_APPS`%ProgramFiles(x86)%\VideoLAN\VLC\vlc.exe`
    ]
  },
  'obs-studio': {
    executables: ['obs64.exe', 'obs32.exe'],
    uninstallNames: ['obs studio'],
    publishers: ['obs project', 'obs studio'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\obs-studio\bin\64bit\obs64.exe`,
      WINDOWS_APPS`%ProgramFiles(x86)%\obs-studio\bin\32bit\obs32.exe`
    ]
  },
  wireshark: {
    executables: ['wireshark.exe'],
    uninstallNames: ['wireshark'],
    publishers: ['wireshark', 'the wireshark developers'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\Wireshark\Wireshark.exe`]
  },
  sysinternals: {
    executables: ['procexp64.exe', 'procexp.exe', 'procmon64.exe', 'procmon.exe'],
    uninstallNames: ['sysinternals'],
    publishers: ['microsoft']
  },
  '7zip': {
    executables: ['7z.exe', '7zfm.exe'],
    uninstallNames: ['7 zip'],
    publishers: ['igor pavlov'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\7-Zip\7zFM.exe`,
      WINDOWS_APPS`%ProgramFiles(x86)%\7-Zip\7zFM.exe`
    ]
  },
  java: {
    executables: ['java.exe', 'javac.exe'],
    uninstallNames: [
      'eclipse temurin jdk',
      'temurin',
      'java se development kit',
      'java tm se development kit',
      'jdk'
    ],
    uninstallExcludes: ['jdk mission control']
  },
  'dotnet-sdk': {
    // dotnet.exe 只证明 runtime；SDK 用 sdk 目录或卸载注册表证明。
    executables: [],
    uninstallNames: ['microsoft net sdk', 'net sdk', 'dotnet sdk'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\dotnet\sdk`,
      WINDOWS_APPS`%LOCALAPPDATA%\Microsoft\dotnet\sdk`
    ]
  },
  go: {
    executables: ['go.exe'],
    uninstallNames: ['go programming language', 'golang'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\Go\bin\go.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\Go\bin\go.exe`
    ]
  },
  rust: {
    executables: ['rustup.exe', 'cargo.exe'],
    uninstallNames: ['rustup', 'rust'],
    knownPaths: [WINDOWS_APPS`%USERPROFILE%\.cargo\bin\rustup.exe`]
  },
  git: {
    executables: ['git.exe'],
    uninstallNames: ['git'],
    uninstallExcludes: ['git extensions'],
    shortcutNames: ['git bash', 'git cmd', 'git gui'],
    knownPaths: [
      WINDOWS_APPS`%ProgramFiles%\Git\cmd\git.exe`,
      WINDOWS_APPS`%LOCALAPPDATA%\Programs\Git\cmd\git.exe`
    ]
  },
  gh: {
    executables: ['gh.exe'],
    uninstallNames: ['github cli'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\GitHub CLI\gh.exe`]
  },
  cmake: {
    executables: ['cmake.exe'],
    uninstallNames: ['cmake'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\CMake\bin\cmake.exe`]
  },
  llvm: {
    executables: ['clang.exe'],
    uninstallNames: ['llvm'],
    knownPaths: [WINDOWS_APPS`%ProgramFiles%\LLVM\bin\clang.exe`]
  },
  msys2: {
    executables: ['msys2.exe'],
    uninstallNames: ['msys2'],
    knownPaths: [WINDOWS_APPS`C:\msys64\msys2.exe`]
  },
  neovim: {
    executables: ['nvim.exe'],
    uninstallNames: ['neovim'],
    knownPaths: [
      WINDOWS_APPS`%LOCALAPPDATA%\nvim\bin\nvim.exe`,
      WINDOWS_APPS`%ProgramFiles%\Neovim\bin\nvim.exe`
    ]
  },
  helix: {
    executables: ['hx.exe'],
    uninstallNames: ['helix'],
    knownPaths: [WINDOWS_APPS`%LOCALAPPDATA%\Programs\helix\hx.exe`]
  },
  awscli: {
    executables: ['aws.exe'],
    uninstallNames: ['aws command line interface', 'aws cli']
  },
  'azure-cli': {
    executables: ['az.exe', 'az.cmd'],
    uninstallNames: ['microsoft azure cli']
  },
  gcloud: {
    executables: ['gcloud.cmd', 'gcloud.exe'],
    uninstallNames: ['google cloud sdk', 'google cloud cli'],
    knownPaths: [WINDOWS_APPS`%LOCALAPPDATA%\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd`]
  },
  'node-lts': {
    // Node LTS/Current 共用 node.exe，不能仅凭 PATH/注册表/快捷方式同时点亮两项。
    probeOnly: true,
    uninstallNames: [],
    shortcutNames: []
  },
  'node-current': {
    probeOnly: true,
    uninstallNames: [],
    shortcutNames: []
  },
  python: {
    uninstallNames: ['python'],
    shortcutNames: [],
    // Python Store 包名带版本号，例如 PythonSoftwareFoundation.Python.3.12。
    appxPrefixes: ['PythonSoftwareFoundation.Python.']
  },
  php: {
    uninstallNames: ['php'],
    shortcutNames: []
  },
  ruby: {
    uninstallNames: ['ruby'],
    shortcutNames: []
  },
  deno: {
    uninstallNames: ['deno'],
    shortcutNames: []
  },
  bun: {
    uninstallNames: ['bun'],
    shortcutNames: []
  }
}

export const DETECTION_RULES = DETECTION_RULE_BY_ITEM

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  for (const value of values) {
    const trimmed = value.trim()
    if (trimmed === '') {
      continue
    }

    const key = trimmed.toLocaleLowerCase('en-US')
    if (!seen.has(key)) {
      seen.add(key)
      result.push(trimmed)
    }
  }

  return result
}

function probeExecutables(probe: string | undefined): string[] {
  if (probe === undefined || probe.trim() === '') {
    return []
  }

  const value = probe.trim()
  const lower = value.toLocaleLowerCase('en-US')

  if (lower.endsWith('.exe') || lower.endsWith('.cmd') || lower.endsWith('.bat')) {
    return [value]
  }

  return [value, `${value}.exe`, `${value}.cmd`, `${value}.bat`]
}

export function detectionRuleFor(item: SoftwareItem): ResolvedDetectionRule {
  const rule = DETECTION_RULE_BY_ITEM[item.id] ?? {}
  const probeNames = rule.probeOnly === true ? [] : probeExecutables(item.probe)

  return {
    executables: uniqueStrings([...(rule.executables ?? []), ...probeNames]),
    // 未显式配置的条目不做名称回退：DB Browser for SQLite、Git Extensions、
    // JDK Mission Control 等同类工具不能因为名称共享 token 就点亮目录项。
    uninstallNames: uniqueStrings(rule.uninstallNames ?? []),
    uninstallExcludes: uniqueStrings(rule.uninstallExcludes ?? []),
    publishers: uniqueStrings(rule.publishers ?? []),
    shortcutNames: uniqueStrings(rule.shortcutNames ?? []),
    knownPaths: uniqueStrings(rule.knownPaths ?? []),
    appxNames: uniqueStrings(rule.appxNames ?? []),
    appxPrefixes: uniqueStrings(rule.appxPrefixes ?? [])
  }
}

/** 统一大小写、Unicode 兼容形式、商标符号和标点，保留字母/数字 token。 */
export function normalizeDetectionName(value: string): string {
  return (
    value
      // 必须在 NFKD 之前去掉商标符号，否则 ™ 会分解成 "TM" 并破坏单词边界。
      .replace(/[™®©]/g, ' ')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('en-US')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .replace(/\s+/g, ' ')
  )
}

/** 完整 token 序列匹配；禁止裸子串，避免 Visual Studio 命中 Visual Studio Code。 */
export function containsNameToken(haystack: string, needle: string): boolean {
  if (haystack === '' || needle === '') {
    return false
  }

  return (
    haystack === needle ||
    haystack.startsWith(`${needle} `) ||
    haystack.endsWith(` ${needle}`) ||
    haystack.includes(` ${needle} `)
  )
}

export function matchesDetectedName(
  candidate: string,
  names: readonly string[],
  excludes: readonly string[] = []
): boolean {
  const normalized = normalizeDetectionName(candidate)
  if (normalized === '') {
    return false
  }

  for (const exclude of excludes) {
    if (containsNameToken(normalized, normalizeDetectionName(exclude))) {
      return false
    }
  }

  return names.some((name) => containsNameToken(normalized, normalizeDetectionName(name)))
}

export function matchesDetectedPublisher(
  candidate: string | null,
  publishers: readonly string[]
): boolean {
  if (publishers.length === 0) {
    return true
  }

  return candidate !== null && matchesDetectedName(candidate, publishers)
}

const SOURCE_LABELS: Readonly<Record<InstalledSource, string>> = {
  'package-manager': '包管理器',
  'uninstall-registry': '系统安装',
  'app-paths': 'App Paths',
  'start-menu': '开始菜单',
  'known-path': '安装目录',
  executable: 'PATH',
  appx: 'Microsoft Store / Appx',
  manual: '手动标记'
}

const SOURCE_DESCRIPTIONS: Readonly<Record<InstalledSource, string>> = {
  'package-manager': 'Scoop/Chocolatey/Daidai 包列表',
  'uninstall-registry': 'Windows 卸载注册表中的已安装程序',
  'app-paths': 'App Paths 注册的启动程序',
  'start-menu': '开始菜单快捷方式指向的程序',
  'known-path': '已知安装目录中存在可执行文件',
  executable: 'PATH 中可执行',
  appx: '当前用户的 Appx/MSIX 包',
  manual: '用户在 Daidai 中手动确认'
}

const SOURCE_PRIORITY: Readonly<Record<InstalledSource, number>> = {
  'package-manager': 0,
  'uninstall-registry': 1,
  'app-paths': 2,
  executable: 3,
  appx: 4,
  'start-menu': 5,
  'known-path': 6,
  manual: 7
}

export function detectionSourceLabel(source: InstalledSource): string {
  return SOURCE_LABELS[source]
}

export function detectionSourceWithProvider(
  source: InstalledSource,
  provider: PackageProviderId | null
): string {
  return source === 'package-manager' ? packageProviderLabel(provider) : SOURCE_LABELS[source]
}

export function detectionSourceDescription(source: InstalledSource): string {
  return SOURCE_DESCRIPTIONS[source]
}

export function detectionSourcePriority(source: InstalledSource): number {
  return SOURCE_PRIORITY[source]
}

function evidenceKey(evidence: DetectionEvidence): string {
  return [
    evidence.source,
    evidence.provider ?? '',
    evidence.name ?? '',
    evidence.version ?? '',
    evidence.path ?? '',
    evidence.detail ?? ''
  ].join('\u0000')
}

/** 去重并按显示优先级排序；UI 用第一个作为主来源。 */
export function sortDetectionEvidence(evidence: readonly DetectionEvidence[]): DetectionEvidence[] {
  const seen = new Set<string>()
  const unique: DetectionEvidence[] = []

  for (const entry of evidence) {
    const key = evidenceKey(entry)
    if (!seen.has(key)) {
      seen.add(key)
      unique.push(entry)
    }
  }

  return unique.sort((left, right) => {
    const priority = detectionSourcePriority(left.source) - detectionSourcePriority(right.source)
    if (priority !== 0) {
      return priority
    }

    return (left.name ?? '').localeCompare(right.name ?? '', 'zh-CN')
  })
}

export function primaryDetectionEvidence(
  evidence: readonly DetectionEvidence[]
): DetectionEvidence | null {
  return sortDetectionEvidence(evidence)[0] ?? null
}
