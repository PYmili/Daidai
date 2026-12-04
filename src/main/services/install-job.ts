import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { findSoftwareItem } from '@shared/catalog'
import { buildInstallPlan, type InstallPlanItem } from '@shared/install-plan'
import type {
  BootstrapRequest,
  CancelJobRequest,
  InstallJobItemResult,
  InstallJobRequest,
  InstallJobResult,
  InstallPhase,
  InstallProgressEvent,
  PackageActionRequest
} from '@shared/install-job'
import { isJobId } from '@shared/install-job'
import {
  isAutoProviderId,
  isDaidaiPackageRef,
  isPackageManagerPreference,
  isPackageProviderId,
  type AutoProviderId,
  type InstallScope,
  type PackageRef,
  type ProviderStatus
} from '@shared/package-managers'
import { normalizeSoftwareSettings } from '@shared/software-settings'
import { bootstrapProgressEvent, bootstrapProvider } from './bootstrap'
import {
  getInstalledRecord,
  installDaidaiPackage,
  uninstallDaidaiPackage,
  upgradeDaidaiPackage,
  type DaidaiEnginePhase,
  type DaidaiEngineProgress
} from './daidai/engine'
import { ensureDaidaiManifestStore, findManifest } from './daidai/manifest-store'
import { runPowerShellScript } from './elevation'
import {
  detectPackageManagers,
  listInstalledPackages,
  type PackageManagerDetectionContext
} from './package-managers'
import {
  buildChocolateyInfoArgs,
  buildChocolateyInstallArgs,
  buildChocolateyUninstallArgs,
  buildChocolateyUpgradeArgs
} from './package-managers/chocolatey'
import {
  CommandExecutionError,
  refreshProcessPath,
  runChocolatey,
  runScoop,
  runScoopStreaming,
  toErrorMessage
} from './package-managers/command'
import {
  currentStoragePathPreferences,
  currentStoragePaths,
  ensureStoragePaths
} from './package-managers/storage-paths'
import {
  buildScoopBucketAddArgs,
  buildScoopInfoArgs,
  buildScoopInstallArgs,
  buildScoopUninstallArgs,
  buildScoopUpdateArgs,
  parseScoopBucketNames
} from './package-managers/scoop'
import { appendRunLog, type RunLogInput } from './runs'

const INSTALL_TIMEOUT_MS = 30 * 60_000
const INFO_TIMEOUT_MS = 90_000
const MAX_MESSAGE_LENGTH = 240
const MAX_ITEMS = 100

const controllers = new Map<string, AbortController>()

export type ProgressEmitter = (event: InstallProgressEvent) => void

class JobCancelledError extends Error {
  constructor() {
    super('任务已取消。')
    this.name = 'JobCancelledError'
  }
}

export type ParsedInstallRequest =
  | { readonly ok: true; readonly request: InstallJobRequest }
  | { readonly ok: false; readonly message: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function parseInstallJobRequest(input: unknown): ParsedInstallRequest {
  if (!isRecord(input)) {
    return { ok: false, message: '安装请求必须是对象。' }
  }

  if (!isJobId(input.jobId)) {
    return { ok: false, message: '安装任务 ID 无效。' }
  }

  if (!isPackageManagerPreference(input.preference)) {
    return { ok: false, message: '底座偏好无效。' }
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, message: '至少选择一个软件。' }
  }

  if (input.items.length > MAX_ITEMS) {
    return { ok: false, message: `一次最多安装 ${MAX_ITEMS} 个软件。` }
  }

  const items: InstallJobRequest['items'][number][] = []

  for (const raw of input.items) {
    if (!isRecord(raw) || typeof raw.itemId !== 'string' || raw.itemId === '') {
      return { ok: false, message: '安装条目缺少 itemId。' }
    }

    items.push({
      itemId: raw.itemId,
      settings: normalizeSoftwareSettings(raw.settings)
    })
  }

  return {
    ok: true,
    request: {
      jobId: input.jobId,
      preference: input.preference,
      items
    }
  }
}

export type ParsedActionRequest =
  | { readonly ok: true; readonly request: PackageActionRequest }
  | { readonly ok: false; readonly message: string }

export function parsePackageActionRequest(input: unknown): ParsedActionRequest {
  if (!isRecord(input)) {
    return { ok: false, message: '操作请求必须是对象。' }
  }

  if (!isJobId(input.jobId)) {
    return { ok: false, message: '任务 ID 无效。' }
  }

  if (typeof input.itemId !== 'string' || input.itemId === '') {
    return { ok: false, message: '缺少软件 ID。' }
  }

  if (!isPackageProviderId(input.provider)) {
    return { ok: false, message: '底座必须是 Scoop、Chocolatey 或 Daidai。' }
  }

  return {
    ok: true,
    request: {
      jobId: input.jobId,
      itemId: input.itemId,
      provider: input.provider
    }
  }
}

export type ParsedBootstrapRequest =
  | { readonly ok: true; readonly request: BootstrapRequest }
  | { readonly ok: false; readonly message: string }

export function parseBootstrapRequest(input: unknown): ParsedBootstrapRequest {
  if (!isRecord(input) || !isJobId(input.jobId) || !isAutoProviderId(input.provider)) {
    return { ok: false, message: '底座安装请求无效。' }
  }

  return { ok: true, request: { jobId: input.jobId, provider: input.provider } }
}

export function parseCancelRequest(input: unknown): CancelJobRequest | null {
  if (!isRecord(input) || !isJobId(input.jobId)) {
    return null
  }

  return { jobId: input.jobId }
}

export function cancelInstallJob(jobId: string): boolean {
  const controller = controllers.get(jobId)

  if (controller === undefined) {
    return false
  }

  controller.abort()
  return true
}

export function isJobActive(jobId: string): boolean {
  return controllers.has(jobId)
}

function cleanMessage(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim()
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…` : text
}

function describeError(error: unknown): string {
  if (error instanceof CommandExecutionError) {
    const stderr = error.stderr.trim()
    return stderr === '' ? error.message : `${error.message}\n${stderr}`
  }

  return toErrorMessage(error)
}

function tail(text: string, length = 2000): string {
  return text.length > length ? text.slice(-length) : text
}

function psLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function psArray(values: readonly string[]): string {
  return `@(${values.map(psLiteral).join(', ')})`
}

/**
 * Scoop 的安装列表不返回 scope，卸载/升级前根据实际目录判断：
 * 全局应用在 %ProgramData%\\scoop\\apps（或 SCOOP_GLOBAL），否则按用户级处理。
 */
export function detectScoopInstalledScope(ref: PackageRef): InstallScope {
  const globalRoot = currentStoragePaths().scoopGlobalRoot
  return existsSync(join(globalRoot, 'apps', ref.id)) ? 'global' : 'user'
}

function providerStatus(
  statuses: readonly ProviderStatus[],
  provider: AutoProviderId
): ProviderStatus | undefined {
  return statuses.find((status) => status.id === provider)
}

function ensureProviderInstalled(
  statuses: readonly ProviderStatus[],
  provider: AutoProviderId
): void {
  const status = providerStatus(statuses, provider)

  if (status === undefined || !status.installed) {
    const label = provider === 'scoop' ? 'Scoop' : 'Chocolatey'
    throw new Error(`${label} 未安装；请先在设置页安装底座。`)
  }
}

function emitProgress(
  emit: ProgressEmitter,
  jobId: string,
  action: InstallProgressEvent['action'],
  itemId: string,
  itemName: string,
  phase: InstallPhase,
  message: string,
  index: number,
  total: number
): void {
  emit({
    jobId,
    action,
    itemId,
    itemName,
    phase,
    message: cleanMessage(message),
    index,
    total
  })
}

async function ensureScoopBucket(
  bucket: string | undefined,
  emit: ProgressEmitter,
  jobId: string,
  itemId: string,
  itemName: string,
  index: number,
  total: number
): Promise<void> {
  if (bucket === undefined) {
    return
  }

  const output = await runScoop(['bucket', 'list'], 30_000)
  const names = parseScoopBucketNames(output).map((name) => name.toLocaleLowerCase('en-US'))

  if (names.includes(bucket.toLocaleLowerCase('en-US'))) {
    return
  }

  emitProgress(
    emit,
    jobId,
    'install',
    itemId,
    itemName,
    'preparing',
    `添加 Scoop bucket：${bucket}`,
    index,
    total
  )
  await runScoop(buildScoopBucketAddArgs(bucket), 120_000)
}

async function verifyPackageExists(plan: InstallPlanItem): Promise<void> {
  if (plan.provider === 'scoop') {
    await runScoop(buildScoopInfoArgs(plan.packageRef), INFO_TIMEOUT_MS)
    return
  }

  await runChocolatey(buildChocolateyInfoArgs(plan.packageRef), INFO_TIMEOUT_MS)
}

async function verifyInstalled(
  plan: InstallPlanItem,
  context: PackageManagerDetectionContext
): Promise<boolean> {
  if (plan.provider === 'daidai') {
    if (!isDaidaiPackageRef(plan.packageRef)) {
      return false
    }

    const record = await getInstalledRecord(context.daidaiStorePath, plan.packageRef.id)

    if (record === null) {
      return false
    }

    return plan.version === null || record.version === plan.version
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const list = await listInstalledPackages(plan.provider, context)
    const found = list.packages.some(
      (pkg) => pkg.id.toLocaleLowerCase('en-US') === plan.packageRef.id.toLocaleLowerCase('en-US')
    )

    if (found) {
      return true
    }

    await new Promise((resolve) => setTimeout(resolve, 800))
  }

  return false
}

function daidaiProgressPhase(phase: DaidaiEnginePhase): InstallPhase {
  switch (phase) {
    case 'preparing':
      return 'preparing'
    case 'verifying':
      return 'verifying'
    default:
      return 'running'
  }
}

function daidaiProgressMessage(progress: DaidaiEngineProgress): string {
  if (progress.percent === null) {
    return progress.message
  }

  const percent = `${String(progress.percent)}%`
  return progress.message.includes(percent) ? progress.message : `${progress.message}（${percent}）`
}

export interface DaidaiInstallOutcome {
  readonly status: InstallJobItemResult['status']
  readonly message: string
  readonly output: string
  readonly version: string | null
}

/**
 * 按目录声明的 Daidai 引用加载内置清单并调用直装引擎。
 * 清单缺失、版本锁定不一致、清单类型/范围与目录冲突都在下载前失败。
 */
export async function runDaidaiInstall(
  plan: InstallPlanItem,
  context: PackageManagerDetectionContext,
  emit: ProgressEmitter,
  jobId: string,
  index: number,
  total: number
): Promise<DaidaiInstallOutcome> {
  const itemName = plan.item.name

  emitProgress(
    emit,
    jobId,
    'install',
    plan.itemId,
    itemName,
    'preparing',
    '加载 Daidai 清单',
    index,
    total
  )
  await ensureDaidaiManifestStore()

  if (!isDaidaiPackageRef(plan.packageRef)) {
    throw new Error(`「${itemName}」的 Daidai 引用无效。`)
  }

  const ref = plan.packageRef
  const manifest = findManifest(ref.id)

  if (manifest === null) {
    throw new Error(`没有可用的 Daidai 清单：${ref.id}。`)
  }

  if (plan.version !== null && manifest.version !== plan.version) {
    throw new Error(`Daidai 清单版本为 ${manifest.version}，与请求的 ${plan.version} 不一致。`)
  }

  if (manifest.strategy !== ref.strategy || manifest.scope !== ref.scope) {
    throw new Error(`Daidai 清单 ${ref.id} 的类型或范围与软件目录声明不一致。`)
  }

  emitProgress(
    emit,
    jobId,
    'install',
    plan.itemId,
    itemName,
    'running',
    `开始安装（daidai，${manifest.version}）`,
    index,
    total
  )

  const result = await installDaidaiPackage({
    manifest,
    storePath: context.daidaiStorePath,
    onProgress: (progress) => {
      emitProgress(
        emit,
        jobId,
        'install',
        plan.itemId,
        itemName,
        daidaiProgressPhase(progress.phase),
        daidaiProgressMessage(progress),
        index,
        total
      )
    }
  })

  if (!result.ok) {
    if (result.cancelled) {
      throw new JobCancelledError()
    }

    return {
      status: 'failed',
      message: result.message,
      output: '',
      version: manifest.version
    }
  }

  emitProgress(
    emit,
    jobId,
    'install',
    plan.itemId,
    itemName,
    'verifying',
    '校验安装结果',
    index,
    total
  )
  const installed = await verifyInstalled(plan, context)

  return {
    status: installed ? 'done' : 'failed',
    message: installed
      ? `已安装 ${itemName} ${manifest.version}`
      : `安装记录未确认 ${itemName} ${manifest.version}；请刷新检测。`,
    output: `daidai · ${manifest.version} · ${manifest.strategy}/${manifest.scope} · ${context.daidaiStorePath}`,
    version: manifest.version
  }
}

async function runScoopUserCommand(
  args: readonly string[],
  emit: ProgressEmitter,
  jobId: string,
  itemId: string,
  itemName: string,
  index: number,
  total: number,
  action: InstallProgressEvent['action']
): Promise<string> {
  const result = await runScoopStreaming(args, {
    timeoutMs: INSTALL_TIMEOUT_MS,
    onLine: (line) => {
      emitProgress(emit, jobId, action, itemId, itemName, 'running', line, index, total)
    },
    onStderr: (line) => {
      emitProgress(emit, jobId, action, itemId, itemName, 'running', line, index, total)
    }
  })

  if (result.code !== 0) {
    throw new Error(`scoop 退出码 ${String(result.code)}\n${tail(result.stderr || result.stdout)}`)
  }

  return [result.stdout, result.stderr].filter(Boolean).join('\n')
}

async function runElevatedProviderCommand(
  provider: AutoProviderId,
  args: readonly string[],
  allowRebootCode: boolean,
  emit: ProgressEmitter,
  jobId: string,
  itemId: string,
  itemName: string,
  index: number,
  total: number,
  action: InstallProgressEvent['action']
): Promise<string> {
  emitProgress(
    emit,
    jobId,
    action,
    itemId,
    itemName,
    'elevating',
    '等待 UAC 授权（需要管理员权限）',
    index,
    total
  )

  const command = provider === 'scoop' ? 'scoop' : 'choco'
  const validCodes = allowRebootCode ? '$code -ne 0 -and $code -ne 3010' : '$code -ne 0'
  const paths = currentStoragePaths()
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    `$env:SCOOP = ${psLiteral(paths.scoopRoot)}`,
    `$env:SCOOP_GLOBAL = ${psLiteral(paths.scoopGlobalRoot)}`,
    `$env:ChocolateyInstall = ${psLiteral(paths.chocolateyRoot)}`,
    `$arguments = ${psArray(args)}`,
    `& ${command} @arguments`,
    '$code = $LASTEXITCODE',
    `if (${validCodes}) { throw "${command} 退出码 $code" }`
  ].join('\n')

  const result = await runPowerShellScript(`${action}-${provider}-${itemId}`, script, {
    elevate: true,
    timeoutMs: INSTALL_TIMEOUT_MS
  })

  if (result.cancelled) {
    throw new JobCancelledError()
  }

  if (!result.ok) {
    throw new Error(result.error ?? `${provider} 执行失败。`)
  }

  return result.output
}

async function performInstall(
  plan: InstallPlanItem,
  context: PackageManagerDetectionContext,
  statuses: readonly ProviderStatus[],
  request: InstallJobRequest,
  emit: ProgressEmitter,
  index: number
): Promise<{ status: InstallJobItemResult['status']; message: string; output: string }> {
  const total = request.items.length
  const itemName = plan.item.name
  const jobId = request.jobId

  if (plan.provider === 'daidai') {
    return runDaidaiInstall(plan, context, emit, jobId, index, total)
  }

  const provider = plan.provider

  emitProgress(
    emit,
    jobId,
    'install',
    plan.itemId,
    itemName,
    'preparing',
    '校验安装包',
    index,
    total
  )
  ensureProviderInstalled(statuses, provider)

  if (provider === 'scoop') {
    await ensureScoopBucket(
      plan.packageRef.bucket,
      emit,
      jobId,
      plan.itemId,
      itemName,
      index,
      total
    )
  }

  await verifyPackageExists(plan)

  const args =
    provider === 'scoop'
      ? buildScoopInstallArgs(plan.packageRef, {
          version: plan.version,
          global: plan.scope === 'global'
        })
      : buildChocolateyInstallArgs(plan.packageRef, {
          version: plan.version,
          cacheLocation: currentStoragePathPreferences().chocolateyCachePath
        })

  emitProgress(
    emit,
    jobId,
    'install',
    plan.itemId,
    itemName,
    'running',
    `开始安装（${provider}${plan.version === null ? '，最新版' : `，${plan.version}`}）`,
    index,
    total
  )

  const output =
    provider === 'scoop' && plan.scope === 'user'
      ? await runScoopUserCommand(args, emit, jobId, plan.itemId, itemName, index, total, 'install')
      : await runElevatedProviderCommand(
          provider,
          args,
          provider === 'chocolatey',
          emit,
          jobId,
          plan.itemId,
          itemName,
          index,
          total,
          'install'
        )

  emitProgress(
    emit,
    jobId,
    'install',
    plan.itemId,
    itemName,
    'verifying',
    '校验安装结果',
    index,
    total
  )
  const installed = await verifyInstalled(plan, context)

  return {
    status: installed ? 'done' : 'failed',
    message: installed
      ? `已安装 ${itemName}`
      : `安装命令已完成，但列表中暂未确认 ${itemName}；请刷新检测。`,
    output
  }
}

async function performPackageAction(
  request: PackageActionRequest,
  action: 'uninstall' | 'upgrade',
  context: PackageManagerDetectionContext,
  statuses: readonly ProviderStatus[],
  emit: ProgressEmitter,
  index: number,
  total: number
): Promise<{
  status: InstallJobItemResult['status']
  message: string
  output: string
  version: string | null
}> {
  const item = findSoftwareItem(request.itemId)

  if (item === undefined) {
    throw new Error(`未知的软件：${request.itemId}`)
  }

  if (request.provider === 'daidai') {
    await ensureDaidaiManifestStore()
    const daidaiRef = item.packages.daidai

    if (daidaiRef === undefined) {
      throw new Error(`「${item.name}」没有 Daidai 包引用。`)
    }

    const existing = await getInstalledRecord(context.daidaiStorePath, daidaiRef.id)

    emitProgress(
      emit,
      request.jobId,
      action,
      item.id,
      item.name,
      'running',
      `${action === 'uninstall' ? '正在卸载' : '正在升级'} ${item.name}`,
      index,
      total
    )

    if (action === 'uninstall') {
      const result = await uninstallDaidaiPackage({
        storePath: context.daidaiStorePath,
        id: daidaiRef.id
      })

      if (!result.ok) {
        if (result.cancelled) {
          throw new JobCancelledError()
        }

        throw new Error(result.message)
      }

      return {
        status: 'done',
        message: result.message,
        output: result.message,
        version: existing?.version ?? null
      }
    }

    const result = await upgradeDaidaiPackage({
      storePath: context.daidaiStorePath,
      id: daidaiRef.id
    })

    if (!result.ok) {
      if (result.cancelled) {
        throw new JobCancelledError()
      }

      throw new Error(result.message)
    }

    return {
      status: 'done',
      message: `已升级 ${item.name} 到 ${result.record.version}`,
      output: `daidai · ${result.record.version} · ${result.record.strategy ?? 'unknown'}/${result.record.scope ?? 'unknown'}`,
      version: result.record.version
    }
  }

  const provider = request.provider
  const ref = item.packages[provider]
  if (ref === undefined) {
    throw new Error(`「${item.name}」没有 ${provider} 包引用。`)
  }

  ensureProviderInstalled(statuses, provider)

  const scope: InstallScope = provider === 'chocolatey' ? 'global' : detectScoopInstalledScope(ref)

  const args =
    action === 'uninstall'
      ? provider === 'scoop'
        ? buildScoopUninstallArgs(ref, { global: scope === 'global' })
        : buildChocolateyUninstallArgs(ref)
      : provider === 'scoop'
        ? buildScoopUpdateArgs(ref, { global: scope === 'global' })
        : buildChocolateyUpgradeArgs(ref, {
            cacheLocation: currentStoragePathPreferences().chocolateyCachePath
          })

  emitProgress(
    emit,
    request.jobId,
    action,
    item.id,
    item.name,
    'running',
    `${action === 'uninstall' ? '正在卸载' : '正在升级'} ${item.name}`,
    index,
    total
  )

  const output =
    provider === 'scoop' && scope === 'user'
      ? await runScoopUserCommand(
          args,
          emit,
          request.jobId,
          item.id,
          item.name,
          index,
          total,
          action
        )
      : await runElevatedProviderCommand(
          provider,
          args,
          provider === 'chocolatey',
          emit,
          request.jobId,
          item.id,
          item.name,
          index,
          total,
          action
        )

  return {
    status: 'done',
    message: action === 'uninstall' ? `已卸载 ${item.name}` : `已升级 ${item.name}`,
    output,
    version: null
  }
}

async function safeLog(userDataPath: string, input: RunLogInput): Promise<void> {
  try {
    await appendRunLog(userDataPath, input)
  } catch {
    // 运行记录写入失败不应改变安装结果。
  }
}

function failedResult(
  itemId: string,
  itemName: string,
  provider: InstallJobItemResult['provider'],
  message: string,
  startedAt: number
): InstallJobItemResult {
  return {
    itemId,
    itemName,
    provider,
    status: 'failed',
    message: cleanMessage(message),
    durationMs: Date.now() - startedAt
  }
}

export async function runInstallJob(
  request: InstallJobRequest,
  context: PackageManagerDetectionContext,
  emit: ProgressEmitter
): Promise<InstallJobResult> {
  const startedAt = new Date().toISOString()
  const controller = new AbortController()
  controllers.set(request.jobId, controller)

  await ensureStoragePaths(context.daidaiUserDataPath)
  await refreshProcessPath()
  const detection = await detectPackageManagers(context)
  const planResult = buildInstallPlan(request.items, request.preference)

  if (!planResult.ok) {
    controllers.delete(request.jobId)
    throw new Error(planResult.errors.map((error) => error.message).join('\n'))
  }

  const plan = planResult.plan
  const results: InstallJobItemResult[] = []
  let cancelled = false

  try {
    for (let index = 0; index < plan.length; index += 1) {
      const item = plan[index]
      if (item === undefined) {
        continue
      }

      const itemStarted = Date.now()

      if (cancelled || controller.signal.aborted) {
        cancelled = true
        emitProgress(
          emit,
          request.jobId,
          'install',
          item.itemId,
          item.item.name,
          'cancelled',
          '任务已取消，未开始。',
          index + 1,
          plan.length
        )
        results.push({
          itemId: item.itemId,
          itemName: item.item.name,
          provider: item.provider,
          status: 'cancelled',
          message: '任务已取消，未开始。',
          durationMs: 0
        })
        continue
      }

      try {
        const outcome = await performInstall(
          item,
          context,
          detection.providers,
          request,
          emit,
          index + 1
        )
        const succeeded = outcome.status === 'done'
        results.push({
          itemId: item.itemId,
          itemName: item.item.name,
          provider: item.provider,
          status: outcome.status,
          message: cleanMessage(outcome.message),
          durationMs: Date.now() - itemStarted
        })
        emitProgress(
          emit,
          request.jobId,
          'install',
          item.itemId,
          item.item.name,
          succeeded ? 'done' : 'failed',
          outcome.message,
          index + 1,
          plan.length
        )
        await safeLog(context.daidaiUserDataPath, {
          kind: 'install',
          title: `安装 ${item.item.name}`,
          status: succeeded ? 'success' : 'failed',
          detail: `${item.provider} · ${item.version ?? '最新版'} · ${item.scope} · ${outcome.message}`,
          output: outcome.output,
          jobId: request.jobId
        })
      } catch (error) {
        if (error instanceof JobCancelledError) {
          cancelled = true
          results.push({
            itemId: item.itemId,
            itemName: item.item.name,
            provider: item.provider,
            status: 'cancelled',
            message: 'UAC 授权已取消。',
            durationMs: Date.now() - itemStarted
          })
          emitProgress(
            emit,
            request.jobId,
            'install',
            item.itemId,
            item.item.name,
            'cancelled',
            'UAC 授权已取消。',
            index + 1,
            plan.length
          )
          await safeLog(context.daidaiUserDataPath, {
            kind: 'install',
            title: `安装 ${item.item.name}`,
            status: 'cancelled',
            detail: 'UAC 授权已取消，未写入机器级状态。',
            jobId: request.jobId
          })
          continue
        }

        const message = describeError(error)
        results.push(failedResult(item.itemId, item.item.name, item.provider, message, itemStarted))
        emitProgress(
          emit,
          request.jobId,
          'install',
          item.itemId,
          item.item.name,
          'failed',
          message,
          index + 1,
          plan.length
        )
        await safeLog(context.daidaiUserDataPath, {
          kind: 'install',
          title: `安装 ${item.item.name}`,
          status: 'failed',
          detail: `${item.provider} · ${item.version ?? '最新版'} · ${item.scope}`,
          output: message,
          jobId: request.jobId
        })
      }
    }

    const successCount = results.filter((result) => result.status === 'done').length
    const failedCount = results.filter((result) => result.status === 'failed').length
    const cancelledCount = results.filter((result) => result.status === 'cancelled').length

    await safeLog(context.daidaiUserDataPath, {
      kind: 'install',
      title: '安装队列完成',
      status: failedCount > 0 ? 'failed' : cancelledCount > 0 ? 'cancelled' : 'success',
      detail: `${successCount} 成功 · ${failedCount} 失败 · ${cancelledCount} 取消`,
      jobId: request.jobId
    })

    return {
      jobId: request.jobId,
      action: 'install',
      startedAt,
      finishedAt: new Date().toISOString(),
      results
    }
  } finally {
    controllers.delete(request.jobId)
  }
}

export async function runPackageAction(
  request: PackageActionRequest,
  action: 'uninstall' | 'upgrade',
  context: PackageManagerDetectionContext,
  emit: ProgressEmitter
): Promise<InstallJobResult> {
  const startedAt = new Date().toISOString()
  const controller = new AbortController()
  controllers.set(request.jobId, controller)

  await ensureStoragePaths(context.daidaiUserDataPath)
  await refreshProcessPath()
  const detection = await detectPackageManagers(context)
  const item = findSoftwareItem(request.itemId)
  const itemName = item?.name ?? request.itemId
  const itemStarted = Date.now()

  try {
    if (controller.signal.aborted) {
      throw new JobCancelledError()
    }

    const outcome = await performPackageAction(
      request,
      action,
      context,
      detection.providers,
      emit,
      1,
      1
    )

    emitProgress(
      emit,
      request.jobId,
      action,
      request.itemId,
      itemName,
      'done',
      outcome.message,
      1,
      1
    )

    await safeLog(context.daidaiUserDataPath, {
      kind: action,
      title: `${action === 'uninstall' ? '卸载' : '升级'} ${itemName}`,
      status: 'success',
      detail:
        request.provider === 'daidai'
          ? `daidai · ${outcome.version ?? '未知版本'}`
          : `${request.provider} · ${outcome.message}`,
      output: outcome.output,
      jobId: request.jobId
    })

    return {
      jobId: request.jobId,
      action,
      startedAt,
      finishedAt: new Date().toISOString(),
      results: [
        {
          itemId: request.itemId,
          itemName,
          provider: request.provider,
          status: 'done',
          message: outcome.message,
          durationMs: Date.now() - itemStarted
        }
      ]
    }
  } catch (error) {
    const cancelled = error instanceof JobCancelledError
    const message = cancelled ? '操作已取消。' : describeError(error)

    emitProgress(
      emit,
      request.jobId,
      action,
      request.itemId,
      itemName,
      cancelled ? 'cancelled' : 'failed',
      message,
      1,
      1
    )

    await safeLog(context.daidaiUserDataPath, {
      kind: action,
      title: `${action === 'uninstall' ? '卸载' : '升级'} ${itemName}`,
      status: cancelled ? 'cancelled' : 'failed',
      detail: message,
      jobId: request.jobId
    })

    return {
      jobId: request.jobId,
      action,
      startedAt,
      finishedAt: new Date().toISOString(),
      results: [
        {
          itemId: request.itemId,
          itemName,
          provider: request.provider,
          status: cancelled ? 'cancelled' : 'failed',
          message,
          durationMs: Date.now() - itemStarted
        }
      ]
    }
  } finally {
    controllers.delete(request.jobId)
  }
}

export async function runBootstrap(
  request: BootstrapRequest,
  context: PackageManagerDetectionContext,
  emit: ProgressEmitter
): Promise<{ result: Awaited<ReturnType<typeof bootstrapProvider>>; finishedAt: string }> {
  const controller = new AbortController()
  controllers.set(request.jobId, controller)

  try {
    await ensureStoragePaths(context.daidaiUserDataPath)
    await refreshProcessPath()

    const result = await bootstrapProvider(request.provider, (phase, message) => {
      emit(bootstrapProgressEvent(request.jobId, request.provider, phase, message))
    })

    const installed = result.status?.installed === true

    await safeLog(context.daidaiUserDataPath, {
      kind: 'bootstrap',
      title: `安装 ${request.provider === 'scoop' ? 'Scoop' : 'Chocolatey'} 底座`,
      status: installed ? 'success' : result.script.cancelled ? 'cancelled' : 'failed',
      detail: installed
        ? `${request.provider} 安装完成`
        : (result.script.error ?? result.status?.error ?? `${request.provider} 安装后检测失败`),
      output: result.script.output,
      jobId: request.jobId
    })

    return {
      result,
      finishedAt: new Date().toISOString()
    }
  } finally {
    controllers.delete(request.jobId)
  }
}
