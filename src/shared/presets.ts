import { findSoftwareItem } from './catalog'
import type { InstallRequestItem } from './install-plan'
import {
  findMirrorTarget,
  findMirrorOption,
  isMirrorTargetId,
  type MirrorTargetId
} from './mirrors'
import type { AutoProviderId, InstallScope } from './package-managers'
import {
  isInstallScope,
  isSoftwareProviderChoice,
  normalizeSoftwareSettings,
  validateVersion,
  type SoftwareProviderChoice
} from './software-settings'

export const PRESET_SCHEMA_VERSION = 1

export type PresetProviderPreference = 'auto' | AutoProviderId

export interface PresetSoftwareEntry {
  readonly itemId: string
  readonly provider: SoftwareProviderChoice
  readonly version: string
  readonly scope: InstallScope
}

export interface PresetMirrorSelection {
  readonly targetId: MirrorTargetId
  readonly optionId: string
}

export interface Preset {
  readonly version: 1
  readonly id: string
  readonly name: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly providerPreference: PresetProviderPreference
  readonly software: readonly PresetSoftwareEntry[]
  readonly mirrors: readonly PresetMirrorSelection[]
}

export interface PresetStoreFile {
  readonly version: 1
  readonly presets: readonly Preset[]
}

export interface CreatePresetRequest {
  readonly name: string
  readonly providerPreference: PresetProviderPreference
  readonly software: readonly InstallRequestItem[]
  readonly mirrors: readonly PresetMirrorSelection[]
}

export type PresetValidationResult =
  { readonly ok: true; readonly preset: Preset } | { readonly ok: false; readonly error: string }

export function isPresetProviderPreference(value: unknown): value is PresetProviderPreference {
  return value === 'auto' || value === 'scoop' || value === 'chocolatey'
}

export function normalizePresetName(raw: string): string | null {
  const name = raw.trim()

  if (name === '' || name.length > 80) {
    return null
  }

  return name
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isValidDate(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && !Number.isNaN(Date.parse(value))
}

function validateSoftwareEntry(raw: unknown): PresetSoftwareEntry | string {
  if (!isRecord(raw)) {
    return '软件条目必须是对象。'
  }

  const { itemId, provider, version, scope } = raw

  if (typeof itemId !== 'string' || itemId === '') {
    return '软件条目缺少 itemId。'
  }

  const item = findSoftwareItem(itemId)
  if (item === undefined) {
    return `未知的软件：${itemId}`
  }

  if (!isSoftwareProviderChoice(provider)) {
    return `「${item.name}」的 provider 无效。`
  }

  if (provider !== 'auto' && item.packages[provider] === undefined) {
    return `「${item.name}」没有 ${provider} 包引用。`
  }

  if (typeof version !== 'string') {
    return `「${item.name}」的版本必须是字符串。`
  }

  const versionValidation = validateVersion(version)
  if (!versionValidation.ok) {
    return `「${item.name}」的版本无效：${versionValidation.message ?? '未知错误'}`
  }

  if (!isInstallScope(scope)) {
    return `「${item.name}」的安装范围无效。`
  }

  return {
    itemId,
    provider,
    version: versionValidation.value ?? '',
    scope
  }
}

function validateMirrorSelection(raw: unknown): PresetMirrorSelection | string {
  if (!isRecord(raw)) {
    return '镜像源条目必须是对象。'
  }

  const { targetId, optionId } = raw

  if (!isMirrorTargetId(targetId)) {
    return `未知的镜像目标：${String(targetId)}`
  }

  if (typeof optionId !== 'string' || optionId === '') {
    return `镜像目标 ${targetId} 缺少选项。`
  }

  const target = findMirrorTarget(targetId)
  if (findMirrorOption(target, optionId) === undefined) {
    return `镜像目标 ${targetId} 没有选项 ${optionId}。`
  }

  return { targetId, optionId }
}

export function validatePreset(raw: unknown): PresetValidationResult {
  if (!isRecord(raw)) {
    return { ok: false, error: '配置方案必须是 JSON 对象。' }
  }

  if (raw.version !== PRESET_SCHEMA_VERSION) {
    return { ok: false, error: `不支持的配置方案版本：${String(raw.version)}` }
  }

  if (typeof raw.id !== 'string' || raw.id === '') {
    return { ok: false, error: '配置方案缺少 id。' }
  }

  const name = typeof raw.name === 'string' ? normalizePresetName(raw.name) : null
  if (name === null) {
    return { ok: false, error: '配置方案名称必须为 1–80 个字符。' }
  }

  if (!isValidDate(raw.createdAt) || !isValidDate(raw.updatedAt)) {
    return { ok: false, error: '配置方案的时间字段无效。' }
  }

  if (!isPresetProviderPreference(raw.providerPreference)) {
    return { ok: false, error: '配置方案的底座偏好无效。' }
  }

  if (!Array.isArray(raw.software)) {
    return { ok: false, error: '配置方案缺少 software 数组。' }
  }

  if (raw.software.length > 200) {
    return { ok: false, error: '配置方案包含过多软件条目。' }
  }

  const software: PresetSoftwareEntry[] = []
  const seen = new Set<string>()

  for (const entry of raw.software) {
    const validated = validateSoftwareEntry(entry)
    if (typeof validated === 'string') {
      return { ok: false, error: validated }
    }

    if (seen.has(validated.itemId)) {
      return { ok: false, error: `配置方案重复包含软件：${validated.itemId}` }
    }

    seen.add(validated.itemId)
    software.push(validated)
  }

  const mirrorsRaw = raw.mirrors ?? []
  if (!Array.isArray(mirrorsRaw)) {
    return { ok: false, error: '配置方案的 mirrors 必须是数组。' }
  }

  const mirrors: PresetMirrorSelection[] = []
  const seenTargets = new Set<string>()

  for (const entry of mirrorsRaw) {
    const validated = validateMirrorSelection(entry)
    if (typeof validated === 'string') {
      return { ok: false, error: validated }
    }

    if (seenTargets.has(validated.targetId)) {
      return { ok: false, error: `配置方案重复包含镜像目标：${validated.targetId}` }
    }

    seenTargets.add(validated.targetId)
    mirrors.push(validated)
  }

  return {
    ok: true,
    preset: {
      version: PRESET_SCHEMA_VERSION,
      id: raw.id,
      name,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      providerPreference: raw.providerPreference,
      software,
      mirrors
    }
  }
}

export function validatePresetStore(raw: unknown): Preset[] | null {
  if (!isRecord(raw) || raw.version !== PRESET_SCHEMA_VERSION || !Array.isArray(raw.presets)) {
    return null
  }

  const presets: Preset[] = []
  for (const entry of raw.presets) {
    const validated = validatePreset(entry)
    if (validated.ok) {
      presets.push(validated.preset)
    }
  }

  return presets
}

export function buildPresetFromRequest(
  request: CreatePresetRequest,
  id: string,
  now: string
): Preset {
  const software = request.software.map((entry) => {
    const settings = normalizeSoftwareSettings(entry.settings)

    return {
      itemId: entry.itemId,
      provider: settings.provider,
      version: settings.version,
      scope: settings.scope
    }
  })

  return {
    version: PRESET_SCHEMA_VERSION,
    id,
    name: normalizePresetName(request.name) ?? '未命名方案',
    createdAt: now,
    updatedAt: now,
    providerPreference: request.providerPreference,
    software,
    mirrors: [...request.mirrors]
  }
}
