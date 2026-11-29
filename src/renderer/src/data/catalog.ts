import type { PackageRefs } from '@shared/package-managers'

export type SoftwareCategoryId = 'runtime' | 'toolchain' | 'editor' | 'container' | 'build'

export interface SoftwareCategory {
  readonly id: SoftwareCategoryId
  readonly label: string
}

export interface SoftwareItem {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly categoryId: SoftwareCategoryId
  readonly version: string
  readonly downloadMb: number
  readonly installMb: number
  readonly installed: boolean
  readonly packages: PackageRefs
  readonly defaultProvider: 'scoop' | 'chocolatey'
  readonly providerOverride?: 'scoop' | 'chocolatey' | 'daidai'
}

/**
 * 示例目录：本轮没有接入系统探测与安装引擎。
 * 接入真实数据后，用主进程返回的软件清单替换此文件。
 *
 * 包名是候选映射；执行真实安装前必须用 `scoop info` / `choco info` 校验。
 * Daidai 引用是计划中的内置清单键；真实 manifest、下载地址、哈希与安装引擎尚未接入。
 * Daidai 不参与自动映射，仅在全局偏好或单项覆盖中手动选择。
 */
export const SOFTWARE_CATEGORIES: readonly SoftwareCategory[] = [
  { id: 'runtime', label: '运行时' },
  { id: 'toolchain', label: '版本与包管理' },
  { id: 'editor', label: '编辑器与终端' },
  { id: 'container', label: '容器与数据库' },
  { id: 'build', label: '构建工具' }
]

export const SOFTWARE_CATALOG: readonly SoftwareItem[] = [
  {
    id: 'node',
    name: 'Node.js',
    description: 'JavaScript 运行时与 npm 包管理器',
    categoryId: 'runtime',
    version: '24.11.0 LTS',
    downloadMb: 32,
    installMb: 110,
    installed: true,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'nodejs-lts' },
      chocolatey: { id: 'nodejs-lts' },
      daidai: { id: 'nodejs-lts', strategy: 'portable', scope: 'user' }
    }
  },
  {
    id: 'python',
    name: 'Python',
    description: 'Python 解释器、pip 与 venv',
    categoryId: 'runtime',
    version: '3.13.5',
    downloadMb: 28,
    installMb: 120,
    installed: false,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'python' },
      chocolatey: { id: 'python' },
      daidai: { id: 'python', strategy: 'installer', scope: 'user' }
    }
  },
  {
    id: 'dotnet',
    name: '.NET SDK',
    description: '.NET 构建工具链与运行时',
    categoryId: 'runtime',
    version: '9.0.300',
    downloadMb: 210,
    installMb: 760,
    installed: false,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'dotnet-sdk' },
      chocolatey: { id: 'dotnet-sdk' },
      daidai: { id: 'dotnet-sdk', strategy: 'installer', scope: 'machine' }
    }
  },
  {
    id: 'git',
    name: 'Git',
    description: '版本控制与 Git Bash',
    categoryId: 'toolchain',
    version: '2.50.1',
    downloadMb: 62,
    installMb: 320,
    installed: true,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'git' },
      chocolatey: { id: 'git' },
      daidai: { id: 'git', strategy: 'installer', scope: 'user' }
    }
  },
  {
    id: 'pnpm',
    name: 'pnpm',
    description: '高性能 Node 包管理器',
    categoryId: 'toolchain',
    version: '10.12.1',
    downloadMb: 4,
    installMb: 12,
    installed: false,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'pnpm' },
      chocolatey: { id: 'pnpm' },
      daidai: { id: 'pnpm', strategy: 'portable', scope: 'user' }
    }
  },
  {
    id: 'uv',
    name: 'uv',
    description: '高速 Python 包与环境管理器',
    categoryId: 'toolchain',
    version: '0.7.19',
    downloadMb: 18,
    installMb: 32,
    installed: false,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'uv' },
      chocolatey: { id: 'uv' },
      daidai: { id: 'uv', strategy: 'portable', scope: 'user' }
    }
  },
  {
    id: 'vscode',
    name: 'Visual Studio Code',
    description: '代码编辑器与扩展生态',
    categoryId: 'editor',
    version: '1.103.0',
    downloadMb: 95,
    installMb: 380,
    installed: true,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'vscode', bucket: 'extras' },
      chocolatey: { id: 'vscode' },
      daidai: { id: 'vscode', strategy: 'installer', scope: 'user' }
    }
  },
  {
    id: 'windows-terminal',
    name: 'Windows Terminal',
    description: '多标签终端与配置文件',
    categoryId: 'editor',
    version: '1.22.2',
    downloadMb: 48,
    installMb: 210,
    installed: true,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'windows-terminal', bucket: 'extras' },
      chocolatey: { id: 'microsoft-windows-terminal' },
      daidai: { id: 'windows-terminal', strategy: 'installer', scope: 'user' }
    }
  },
  {
    id: 'powershell',
    name: 'PowerShell 7',
    description: '跨平台命令行与脚本运行时',
    categoryId: 'editor',
    version: '7.5.2',
    downloadMb: 108,
    installMb: 280,
    installed: false,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'pwsh' },
      chocolatey: { id: 'powershell-core' },
      daidai: { id: 'powershell', strategy: 'installer', scope: 'machine' }
    }
  },
  {
    id: 'docker',
    name: 'Docker Desktop',
    description: '容器运行时与 Docker Compose',
    categoryId: 'container',
    version: '4.43.1',
    downloadMb: 620,
    installMb: 2200,
    installed: false,
    defaultProvider: 'chocolatey',
    packages: {
      chocolatey: { id: 'docker-desktop' },
      daidai: { id: 'docker-desktop', strategy: 'installer', scope: 'machine' }
    }
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    description: '关系型数据库与 psql 客户端',
    categoryId: 'container',
    version: '17.5',
    downloadMb: 320,
    installMb: 1100,
    installed: false,
    defaultProvider: 'chocolatey',
    packages: {
      chocolatey: { id: 'postgresql' },
      daidai: { id: 'postgresql', strategy: 'installer', scope: 'machine' }
    }
  },
  {
    id: 'redis',
    name: 'Redis',
    description: '内存数据结构存储',
    categoryId: 'container',
    version: '8.0.2',
    downloadMb: 28,
    installMb: 95,
    installed: false,
    defaultProvider: 'chocolatey',
    packages: {
      scoop: { id: 'redis' },
      chocolatey: { id: 'redis' },
      daidai: { id: 'redis', strategy: 'portable', scope: 'user' }
    }
  },
  {
    id: 'cmake',
    name: 'CMake',
    description: '跨平台构建系统生成器',
    categoryId: 'build',
    version: '4.1.0',
    downloadMb: 42,
    installMb: 180,
    installed: false,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'cmake' },
      chocolatey: { id: 'cmake' },
      daidai: { id: 'cmake', strategy: 'portable', scope: 'user' }
    }
  },
  {
    id: 'ninja',
    name: 'Ninja',
    description: '高性能构建执行器',
    categoryId: 'build',
    version: '1.13.1',
    downloadMb: 1,
    installMb: 5,
    installed: false,
    defaultProvider: 'scoop',
    packages: {
      scoop: { id: 'ninja' },
      chocolatey: { id: 'ninja' },
      daidai: { id: 'ninja', strategy: 'portable', scope: 'user' }
    }
  }
]

export const INITIAL_SELECTED_IDS: readonly string[] = ['pnpm', 'python', 'uv', 'postgresql']
