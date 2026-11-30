import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  buildPresetFromRequest,
  isPresetProviderPreference,
  normalizePresetName,
  validatePreset,
  validatePresetStore,
  type CreatePresetRequest,
  type Preset,
  type PresetStoreFile
} from '@shared/presets'

const PRESETS_FILE = 'presets.json'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function getPresetsPath(userDataPath: string): string {
  return join(userDataPath, PRESETS_FILE)
}

async function readStore(userDataPath: string): Promise<Preset[]> {
  let raw: string

  try {
    raw = await readFile(getPresetsPath(userDataPath), 'utf8')
  } catch {
    return []
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('presets.json 不是合法的 JSON；请备份后删除该文件再试。')
  }

  const presets = validatePresetStore(parsed)
  if (presets === null) {
    throw new Error('presets.json 的格式无效；请备份后删除该文件再试。')
  }

  return presets
}

async function writeStore(userDataPath: string, presets: readonly Preset[]): Promise<void> {
  const file = getPresetsPath(userDataPath)
  await mkdir(dirname(file), { recursive: true })
  const body: PresetStoreFile = { version: 1, presets: [...presets] }
  const temp = `${file}.daidai.tmp`
  await writeFile(temp, `${JSON.stringify(body, null, 2)}\n`, 'utf8')
  await rename(temp, file)
}

function uniqueName(existing: readonly Preset[], requested: string): string {
  const base = requested
  let candidate = base
  let index = 2

  while (existing.some((preset) => preset.name === candidate)) {
    candidate = `${base} (${index})`
    index += 1
  }

  return candidate
}

export async function listPresets(userDataPath: string): Promise<Preset[]> {
  const presets = await readStore(userDataPath)
  return [...presets].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function createPreset(userDataPath: string, input: unknown): Promise<Preset> {
  if (!isRecord(input)) {
    throw new Error('配置方案请求必须是对象。')
  }

  const name = typeof input.name === 'string' ? normalizePresetName(input.name) : null
  if (name === null) {
    throw new Error('配置方案名称必须为 1–80 个字符。')
  }

  if (!isPresetProviderPreference(input.providerPreference)) {
    throw new Error('配置方案的底座偏好无效。')
  }

  if (!Array.isArray(input.software)) {
    throw new Error('配置方案缺少 software 数组。')
  }

  for (const entry of input.software) {
    if (!isRecord(entry) || typeof entry.itemId !== 'string' || !isRecord(entry.settings)) {
      throw new Error('配置方案的软件条目无效。')
    }
  }

  if (!Array.isArray(input.mirrors)) {
    throw new Error('配置方案缺少 mirrors 数组。')
  }

  for (const entry of input.mirrors) {
    if (
      !isRecord(entry) ||
      typeof entry.targetId !== 'string' ||
      typeof entry.optionId !== 'string'
    ) {
      throw new Error('配置方案的镜像条目无效。')
    }
  }

  const request = input as unknown as CreatePresetRequest
  const existing = await readStore(userDataPath)
  const now = new Date().toISOString()
  const preset = buildPresetFromRequest(
    { ...request, name: uniqueName(existing, name) },
    randomUUID(),
    now
  )

  const validation = validatePreset(preset)
  if (!validation.ok) {
    throw new Error(validation.error)
  }

  await writeStore(userDataPath, [validation.preset, ...existing])

  return validation.preset
}

export async function deletePreset(userDataPath: string, id: string): Promise<void> {
  if (typeof id !== 'string' || id === '') {
    throw new Error('缺少配置方案 ID。')
  }

  const existing = await readStore(userDataPath)
  const remaining = existing.filter((preset) => preset.id !== id)

  if (remaining.length === existing.length) {
    throw new Error('配置方案不存在。')
  }

  await writeStore(userDataPath, remaining)
}

export async function findPreset(userDataPath: string, id: string): Promise<Preset> {
  const existing = await readStore(userDataPath)
  const preset = existing.find((entry) => entry.id === id)

  if (preset === undefined) {
    throw new Error('配置方案不存在。')
  }

  return preset
}

export async function exportPreset(
  userDataPath: string,
  id: string,
  filePath: string
): Promise<string> {
  const preset = await findPreset(userDataPath, id)
  await mkdir(dirname(filePath), { recursive: true }).catch(() => {})
  await writeFile(filePath, `${JSON.stringify(preset, null, 2)}\n`, 'utf8')
  return filePath
}

export async function importPreset(userDataPath: string, filePath: string): Promise<Preset> {
  let raw: string

  try {
    raw = await readFile(filePath, 'utf8')
  } catch {
    throw new Error('无法读取配置方案文件。')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('配置方案文件不是合法的 JSON。')
  }

  const validation = validatePreset(parsed)
  if (!validation.ok) {
    throw new Error(validation.error)
  }

  const existing = await readStore(userDataPath)
  const now = new Date().toISOString()
  const imported: Preset = {
    ...validation.preset,
    id: randomUUID(),
    name: uniqueName(existing, validation.preset.name),
    updatedAt: now
  }

  await writeStore(userDataPath, [imported, ...existing])

  return imported
}
