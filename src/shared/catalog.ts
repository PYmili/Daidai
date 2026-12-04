import type { AutoProviderId, PackageRefs } from './package-managers'

export type SoftwareCategoryId =
  'runtime' | 'toolchain' | 'editor' | 'container' | 'build' | 'utility'

export interface SoftwareCategory {
  readonly id: SoftwareCategoryId
  readonly label: string
  readonly defaultProvider: AutoProviderId
  readonly note: string
}

export interface SoftwareItem {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly categoryId: SoftwareCategoryId
  readonly packages: PackageRefs
  readonly defaultProvider: AutoProviderId
  /** 用于在未通过包管理器安装时探测可执行文件；固定字符串，不接受渲染器输入。 */
  readonly probe?: string
  readonly tags?: readonly string[]
}

type SoftwareItemSeed = Omit<SoftwareItem, 'defaultProvider'>

export const SOFTWARE_CATEGORIES: readonly SoftwareCategory[] = [
  {
    id: 'runtime',
    label: '运行时',
    defaultProvider: 'scoop',
    note: '用户级安装，通常无需 UAC'
  },
  {
    id: 'toolchain',
    label: '版本与包管理',
    defaultProvider: 'scoop',
    note: 'CLI 工具为主，用户级'
  },
  {
    id: 'editor',
    label: '编辑器与终端',
    defaultProvider: 'scoop',
    note: 'extras 提供 VS Code、Windows Terminal 等'
  },
  {
    id: 'container',
    label: '容器与数据库',
    defaultProvider: 'chocolatey',
    note: '系统服务/安装器，通常需要 UAC'
  },
  {
    id: 'build',
    label: '构建与命令行',
    defaultProvider: 'scoop',
    note: 'CLI 工具为主，用户级'
  },
  {
    id: 'utility',
    label: '桌面工具',
    defaultProvider: 'chocolatey',
    note: '桌面安装器，通常需要 UAC'
  }
]

const CATEGORY_BY_ID = new Map(SOFTWARE_CATEGORIES.map((category) => [category.id, category]))

function defaultProviderFor(categoryId: SoftwareCategoryId, packages: PackageRefs): AutoProviderId {
  const preferred = CATEGORY_BY_ID.get(categoryId)?.defaultProvider ?? 'scoop'

  if (packages[preferred] !== undefined) {
    return preferred
  }

  const fallback: AutoProviderId = preferred === 'scoop' ? 'chocolatey' : 'scoop'

  if (packages[fallback] !== undefined) {
    return fallback
  }

  throw new Error(`软件目录项缺少可用的 Scoop/Chocolatey 包引用：${categoryId}`)
}

/**
 * 真实软件目录。
 *
 * 外部包名是候选映射：安装前必须用 `scoop info` / `choco info` 校验。
 * 目录只保留真实包引用，不包含版本、体积、安装状态等运行时数据；
 * 这些数据由主进程扫描系统后提供。`packages.daidai` 只是内置清单的候选键，
 * auto 永不选择 Daidai，只有用户手动覆盖或全局偏好为 daidai 时才使用。
 */
const SOFTWARE_ITEMS: readonly SoftwareItemSeed[] = [
  {
    id: 'node-lts',
    name: 'Node.js LTS',
    description: 'JavaScript 运行时、npm 与长期支持版本',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'nodejs-lts' },
      chocolatey: { id: 'nodejs-lts' },
      daidai: { id: 'node-lts', strategy: 'portable', scope: 'user' }
    },
    probe: 'node',
    tags: ['javascript', 'npm']
  },
  {
    id: 'node-current',
    name: 'Node.js Current',
    description: 'JavaScript 运行时的最新特性版本',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'nodejs' },
      chocolatey: { id: 'nodejs' }
    },
    probe: 'node',
    tags: ['javascript', 'npm']
  },
  {
    id: 'python',
    name: 'Python',
    description: 'Python 解释器、pip 与 venv',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'python' },
      chocolatey: { id: 'python' }
    },
    probe: 'python',
    tags: ['pip', 'venv']
  },
  {
    id: 'dotnet-sdk',
    name: '.NET SDK',
    description: '.NET 构建工具链与运行时',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'dotnet-sdk' },
      chocolatey: { id: 'dotnet-sdk' }
    },
    tags: ['csharp', 'fsharp']
  },
  {
    id: 'go',
    name: 'Go',
    description: 'Go 工具链与标准库',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'go' },
      chocolatey: { id: 'golang' }
    },
    probe: 'go',
    tags: ['golang']
  },
  {
    id: 'rust',
    name: 'Rust',
    description: 'Rust 工具链与 rustup',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'rustup' },
      chocolatey: { id: 'rustup.install' }
    },
    probe: 'rustup',
    tags: ['cargo', 'rustup']
  },
  {
    id: 'java',
    name: 'Eclipse Temurin JDK',
    description: 'OpenJDK 长期支持发行版',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'temurin-jdk', bucket: 'java' },
      chocolatey: { id: 'temurin' }
    },
    probe: 'java',
    tags: ['jdk', 'java']
  },
  {
    id: 'php',
    name: 'PHP',
    description: 'PHP 解释器与 CLI',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'php' },
      chocolatey: { id: 'php' }
    },
    probe: 'php'
  },
  {
    id: 'ruby',
    name: 'Ruby',
    description: 'Ruby 解释器与 RubyGems',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'ruby' },
      chocolatey: { id: 'ruby' }
    },
    probe: 'ruby',
    tags: ['gem']
  },
  {
    id: 'deno',
    name: 'Deno',
    description: '安全的 TypeScript/JavaScript 运行时',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'deno' },
      chocolatey: { id: 'deno' }
    },
    probe: 'deno',
    tags: ['typescript']
  },
  {
    id: 'bun',
    name: 'Bun',
    description: '一体化 JavaScript 运行时与包管理器',
    categoryId: 'runtime',
    packages: {
      scoop: { id: 'bun' },
      chocolatey: { id: 'bun' }
    },
    probe: 'bun',
    tags: ['javascript']
  },
  {
    id: 'git',
    name: 'Git',
    description: '版本控制与 Git Bash',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'git' },
      chocolatey: { id: 'git' }
    },
    probe: 'git'
  },
  {
    id: 'gh',
    name: 'GitHub CLI',
    description: 'GitHub 仓库、Issue 与 PR 命令行',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'gh' },
      chocolatey: { id: 'gh' }
    },
    probe: 'gh',
    tags: ['github']
  },
  {
    id: 'pnpm',
    name: 'pnpm',
    description: '高性能 Node 包管理器',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'pnpm' },
      chocolatey: { id: 'pnpm' }
    },
    probe: 'pnpm',
    tags: ['node']
  },
  {
    id: 'yarn',
    name: 'Yarn',
    description: 'Node 包管理器与工作区',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'yarn' },
      chocolatey: { id: 'yarn' }
    },
    probe: 'yarn',
    tags: ['node']
  },
  {
    id: 'uv',
    name: 'uv',
    description: '高速 Python 包与环境管理器',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'uv' },
      chocolatey: { id: 'uv' },
      daidai: { id: 'uv', strategy: 'portable', scope: 'user' }
    },
    probe: 'uv',
    tags: ['python']
  },
  {
    id: 'poetry',
    name: 'Poetry',
    description: 'Python 依赖管理与打包',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'poetry' }
    },
    probe: 'poetry',
    tags: ['python']
  },
  {
    id: 'pipx',
    name: 'pipx',
    description: '隔离安装 Python CLI 工具',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'pipx' },
      chocolatey: { id: 'pipx' }
    },
    probe: 'pipx',
    tags: ['python']
  },
  {
    id: 'cmake',
    name: 'CMake',
    description: '跨平台构建系统生成器',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'cmake' },
      chocolatey: { id: 'cmake' },
      daidai: { id: 'cmake', strategy: 'installer', scope: 'machine' }
    },
    probe: 'cmake'
  },
  {
    id: 'ninja',
    name: 'Ninja',
    description: '高性能构建执行器',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'ninja' },
      chocolatey: { id: 'ninja' },
      daidai: { id: 'ninja', strategy: 'portable', scope: 'user' }
    },
    probe: 'ninja'
  },
  {
    id: 'make',
    name: 'GNU Make',
    description: 'Make 构建工具',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'make' },
      chocolatey: { id: 'make' }
    },
    probe: 'make'
  },
  {
    id: 'maven',
    name: 'Apache Maven',
    description: 'Java 项目构建与依赖管理',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'maven' },
      chocolatey: { id: 'maven' }
    },
    probe: 'mvn',
    tags: ['java']
  },
  {
    id: 'gradle',
    name: 'Gradle',
    description: 'JVM 构建工具链',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'gradle' },
      chocolatey: { id: 'gradle' }
    },
    probe: 'gradle',
    tags: ['java', 'kotlin']
  },
  {
    id: 'zig',
    name: 'Zig',
    description: '系统编程语言与 C/C++ 工具链',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'zig' },
      chocolatey: { id: 'zig' }
    },
    probe: 'zig'
  },
  {
    id: 'llvm',
    name: 'LLVM',
    description: 'Clang 编译器与 LLVM 工具链',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'llvm' },
      chocolatey: { id: 'llvm' }
    },
    probe: 'clang'
  },
  {
    id: 'msys2',
    name: 'MSYS2',
    description: 'Windows 上的 POSIX 开发环境',
    categoryId: 'toolchain',
    packages: {
      scoop: { id: 'msys2' },
      chocolatey: { id: 'msys2' }
    },
    probe: 'msys2'
  },
  {
    id: 'vscode',
    name: 'Visual Studio Code',
    description: '代码编辑器与扩展生态',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'vscode', bucket: 'extras' },
      chocolatey: { id: 'vscode' }
    },
    probe: 'code'
  },
  {
    id: 'windows-terminal',
    name: 'Windows Terminal',
    description: '多标签终端与配置文件',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'windows-terminal', bucket: 'extras' },
      chocolatey: { id: 'microsoft-windows-terminal' }
    },
    probe: 'wt'
  },
  {
    id: 'powershell',
    name: 'PowerShell 7',
    description: '跨平台命令行与脚本运行时',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'pwsh' },
      chocolatey: { id: 'powershell-core' }
    },
    probe: 'pwsh'
  },
  {
    id: 'neovim',
    name: 'Neovim',
    description: '可扩展的模态编辑器',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'neovim' },
      chocolatey: { id: 'neovim' }
    },
    probe: 'nvim'
  },
  {
    id: 'notepadpp',
    name: 'Notepad++',
    description: '轻量文本与代码编辑器',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'notepadplusplus', bucket: 'extras' },
      chocolatey: { id: 'notepadplusplus' }
    },
    probe: 'notepad++'
  },
  {
    id: 'helix',
    name: 'Helix',
    description: '终端模态编辑器',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'helix' }
    },
    probe: 'hx'
  },
  {
    id: 'jetbrains-toolbox',
    name: 'JetBrains Toolbox',
    description: 'JetBrains IDE 安装与更新管理',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'jetbrains-toolbox', bucket: 'extras' }
    }
  },
  {
    id: 'sublime-text',
    name: 'Sublime Text',
    description: '高性能文本编辑器',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'sublime-text', bucket: 'extras' }
    }
  },
  {
    id: 'cursor',
    name: 'Cursor',
    description: '内置 AI 辅助的代码编辑器',
    categoryId: 'editor',
    packages: {
      scoop: { id: 'cursor', bucket: 'extras' }
    }
  },
  {
    id: 'docker-desktop',
    name: 'Docker Desktop',
    description: '容器运行时与 Docker Compose',
    categoryId: 'container',
    packages: {
      chocolatey: { id: 'docker-desktop' }
    }
  },
  {
    id: 'podman-desktop',
    name: 'Podman Desktop',
    description: '无守护进程容器管理与 Kubernetes',
    categoryId: 'container',
    packages: {
      scoop: { id: 'podman-desktop', bucket: 'extras' },
      chocolatey: { id: 'podman-desktop' }
    }
  },
  {
    id: 'kubectl',
    name: 'kubectl',
    description: 'Kubernetes 命令行客户端',
    categoryId: 'container',
    packages: {
      scoop: { id: 'kubectl' },
      chocolatey: { id: 'kubernetes-cli' }
    },
    probe: 'kubectl'
  },
  {
    id: 'helm',
    name: 'Helm',
    description: 'Kubernetes 包管理',
    categoryId: 'container',
    packages: {
      scoop: { id: 'helm' },
      chocolatey: { id: 'kubernetes-helm' }
    },
    probe: 'helm'
  },
  {
    id: 'minikube',
    name: 'minikube',
    description: '本地单节点 Kubernetes',
    categoryId: 'container',
    packages: {
      scoop: { id: 'minikube' },
      chocolatey: { id: 'minikube' }
    },
    probe: 'minikube'
  },
  {
    id: 'k9s',
    name: 'k9s',
    description: 'Kubernetes 终端管理界面',
    categoryId: 'container',
    packages: {
      scoop: { id: 'k9s' },
      chocolatey: { id: 'k9s' }
    },
    probe: 'k9s'
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    description: '关系型数据库与 psql 客户端',
    categoryId: 'container',
    packages: {
      scoop: { id: 'postgresql' },
      chocolatey: { id: 'postgresql' }
    },
    probe: 'psql'
  },
  {
    id: 'mysql',
    name: 'MySQL',
    description: 'MySQL 数据库服务与客户端',
    categoryId: 'container',
    packages: {
      scoop: { id: 'mysql' },
      chocolatey: { id: 'mysql' }
    },
    probe: 'mysql'
  },
  {
    id: 'redis',
    name: 'Redis',
    description: '内存数据结构存储',
    categoryId: 'container',
    packages: {
      scoop: { id: 'redis' },
      chocolatey: { id: 'redis' }
    },
    probe: 'redis-server'
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    description: '文档数据库服务与 mongosh',
    categoryId: 'container',
    packages: {
      scoop: { id: 'mongodb' },
      chocolatey: { id: 'mongodb' }
    },
    probe: 'mongod'
  },
  {
    id: 'sqlite',
    name: 'SQLite',
    description: '嵌入式数据库与 sqlite3 CLI',
    categoryId: 'container',
    packages: {
      scoop: { id: 'sqlite' },
      chocolatey: { id: 'sqlite' }
    },
    probe: 'sqlite3'
  },
  {
    id: 'dbeaver',
    name: 'DBeaver',
    description: '通用数据库管理工具',
    categoryId: 'container',
    packages: {
      scoop: { id: 'dbeaver', bucket: 'extras' },
      chocolatey: { id: 'dbeaver' }
    }
  },
  {
    id: 'pgadmin',
    name: 'pgAdmin 4',
    description: 'PostgreSQL 图形化管理工具',
    categoryId: 'container',
    packages: {
      chocolatey: { id: 'pgadmin4' }
    }
  },
  {
    id: 'mysql-workbench',
    name: 'MySQL Workbench',
    description: 'MySQL 图形化设计与查询工具',
    categoryId: 'container',
    packages: {
      chocolatey: { id: 'mysql-workbench' }
    }
  },
  {
    id: 'mongodb-compass',
    name: 'MongoDB Compass',
    description: 'MongoDB 图形化管理工具',
    categoryId: 'container',
    packages: {
      scoop: { id: 'mongodb-compass', bucket: 'extras' },
      chocolatey: { id: 'mongodb-compass' }
    }
  },
  {
    id: '7zip',
    name: '7-Zip',
    description: '压缩与解压工具',
    categoryId: 'build',
    packages: {
      scoop: { id: '7zip' },
      chocolatey: { id: '7zip' },
      daidai: { id: '7zip', strategy: 'installer', scope: 'machine' }
    },
    probe: '7z'
  },
  {
    id: 'ripgrep',
    name: 'ripgrep',
    description: '高速递归文本搜索',
    categoryId: 'build',
    packages: {
      scoop: { id: 'ripgrep' },
      chocolatey: { id: 'ripgrep' }
    },
    probe: 'rg'
  },
  {
    id: 'fd',
    name: 'fd',
    description: '快速文件查找工具',
    categoryId: 'build',
    packages: {
      scoop: { id: 'fd' },
      chocolatey: { id: 'fd' }
    },
    probe: 'fd'
  },
  {
    id: 'fzf',
    name: 'fzf',
    description: '模糊查找与交互式过滤',
    categoryId: 'build',
    packages: {
      scoop: { id: 'fzf' },
      chocolatey: { id: 'fzf' }
    },
    probe: 'fzf'
  },
  {
    id: 'bat',
    name: 'bat',
    description: '带语法高亮的 cat 替代品',
    categoryId: 'build',
    packages: {
      scoop: { id: 'bat' },
      chocolatey: { id: 'bat' }
    },
    probe: 'bat'
  },
  {
    id: 'jq',
    name: 'jq',
    description: 'JSON 命令行处理器',
    categoryId: 'build',
    packages: {
      scoop: { id: 'jq' },
      chocolatey: { id: 'jq' }
    },
    probe: 'jq'
  },
  {
    id: 'yq',
    name: 'yq',
    description: 'YAML/JSON 命令行处理器',
    categoryId: 'build',
    packages: {
      scoop: { id: 'yq' },
      chocolatey: { id: 'yq' }
    },
    probe: 'yq'
  },
  {
    id: 'curl',
    name: 'curl',
    description: '命令行 HTTP 客户端',
    categoryId: 'build',
    packages: {
      scoop: { id: 'curl' },
      chocolatey: { id: 'curl' }
    },
    probe: 'curl'
  },
  {
    id: 'wget',
    name: 'wget',
    description: '命令行下载工具',
    categoryId: 'build',
    packages: {
      scoop: { id: 'wget' },
      chocolatey: { id: 'wget' }
    },
    probe: 'wget'
  },
  {
    id: 'ffmpeg',
    name: 'FFmpeg',
    description: '音视频转码与处理',
    categoryId: 'build',
    packages: {
      scoop: { id: 'ffmpeg' },
      chocolatey: { id: 'ffmpeg' }
    },
    probe: 'ffmpeg'
  },
  {
    id: 'imagemagick',
    name: 'ImageMagick',
    description: '图像转换与处理工具',
    categoryId: 'build',
    packages: {
      scoop: { id: 'imagemagick' },
      chocolatey: { id: 'imagemagick' }
    },
    probe: 'magick'
  },
  {
    id: 'pandoc',
    name: 'Pandoc',
    description: '通用文档格式转换',
    categoryId: 'build',
    packages: {
      scoop: { id: 'pandoc' },
      chocolatey: { id: 'pandoc' }
    },
    probe: 'pandoc'
  },
  {
    id: 'hugo',
    name: 'Hugo',
    description: '静态站点生成器',
    categoryId: 'build',
    packages: {
      scoop: { id: 'hugo' },
      chocolatey: { id: 'hugo' }
    },
    probe: 'hugo'
  },
  {
    id: 'terraform',
    name: 'Terraform',
    description: '基础设施即代码',
    categoryId: 'build',
    packages: {
      scoop: { id: 'terraform' },
      chocolatey: { id: 'terraform' }
    },
    probe: 'terraform'
  },
  {
    id: 'opentofu',
    name: 'OpenTofu',
    description: 'Terraform 的开源分支',
    categoryId: 'build',
    packages: {
      scoop: { id: 'opentofu' },
      chocolatey: { id: 'opentofu' }
    },
    probe: 'tofu'
  },
  {
    id: 'awscli',
    name: 'AWS CLI',
    description: 'Amazon Web Services 命令行',
    categoryId: 'build',
    packages: {
      scoop: { id: 'aws' },
      chocolatey: { id: 'awscli' }
    },
    probe: 'aws'
  },
  {
    id: 'azure-cli',
    name: 'Azure CLI',
    description: 'Microsoft Azure 命令行',
    categoryId: 'build',
    packages: {
      scoop: { id: 'azure-cli' },
      chocolatey: { id: 'azure-cli' }
    },
    probe: 'az'
  },
  {
    id: 'gcloud',
    name: 'Google Cloud CLI',
    description: 'Google Cloud 命令行',
    categoryId: 'build',
    packages: {
      scoop: { id: 'gcloud', bucket: 'extras' },
      chocolatey: { id: 'gcloudsdk' }
    },
    probe: 'gcloud'
  },
  {
    id: 'postman',
    name: 'Postman',
    description: 'API 调试与协作',
    categoryId: 'build',
    packages: {
      scoop: { id: 'postman', bucket: 'extras' },
      chocolatey: { id: 'postman' }
    }
  },
  {
    id: 'insomnia',
    name: 'Insomnia',
    description: 'API 客户端与设计工具',
    categoryId: 'build',
    packages: {
      scoop: { id: 'insomnia', bucket: 'extras' },
      chocolatey: { id: 'insomnia' }
    }
  },
  {
    id: 'bruno',
    name: 'Bruno',
    description: '离线优先的 API 客户端',
    categoryId: 'build',
    packages: {
      scoop: { id: 'bruno', bucket: 'extras' },
      chocolatey: { id: 'bruno' }
    }
  },
  {
    id: 'everything',
    name: 'Everything',
    description: '文件名即时搜索',
    categoryId: 'utility',
    packages: {
      scoop: { id: 'everything', bucket: 'extras' },
      chocolatey: { id: 'everything' }
    }
  },
  {
    id: 'powertoys',
    name: 'PowerToys',
    description: 'Windows 效率工具集',
    categoryId: 'utility',
    packages: {
      scoop: { id: 'powertoys', bucket: 'extras' },
      chocolatey: { id: 'powertoys' }
    }
  },
  {
    id: 'sharex',
    name: 'ShareX',
    description: '截图、录屏与分享',
    categoryId: 'utility',
    packages: {
      scoop: { id: 'sharex', bucket: 'extras' },
      chocolatey: { id: 'sharex' }
    }
  },
  {
    id: 'vlc',
    name: 'VLC',
    description: '多媒体播放器',
    categoryId: 'utility',
    packages: {
      scoop: { id: 'vlc', bucket: 'extras' },
      chocolatey: { id: 'vlc' }
    }
  },
  {
    id: 'obs-studio',
    name: 'OBS Studio',
    description: '录屏与直播推流',
    categoryId: 'utility',
    packages: {
      scoop: { id: 'obs-studio', bucket: 'extras' },
      chocolatey: { id: 'obs-studio' }
    }
  },
  {
    id: 'wireshark',
    name: 'Wireshark',
    description: '网络协议分析',
    categoryId: 'utility',
    packages: {
      scoop: { id: 'wireshark', bucket: 'extras' },
      chocolatey: { id: 'wireshark' }
    }
  },
  {
    id: 'sysinternals',
    name: 'Sysinternals Suite',
    description: 'Windows 系统诊断工具集',
    categoryId: 'utility',
    packages: {
      scoop: { id: 'sysinternals', bucket: 'extras' },
      chocolatey: { id: 'sysinternals' }
    }
  }
]

export const SOFTWARE_CATALOG: readonly SoftwareItem[] = SOFTWARE_ITEMS.map((item) => ({
  ...item,
  defaultProvider: defaultProviderFor(item.categoryId, item.packages)
}))

const SOFTWARE_BY_ID = new Map(SOFTWARE_CATALOG.map((item) => [item.id, item]))

export function findSoftwareItem(id: string): SoftwareItem | undefined {
  return SOFTWARE_BY_ID.get(id)
}

export function isSoftwareId(value: unknown): value is string {
  return typeof value === 'string' && SOFTWARE_BY_ID.has(value)
}

export function categoryLabel(categoryId: SoftwareCategoryId): string {
  return CATEGORY_BY_ID.get(categoryId)?.label ?? categoryId
}
