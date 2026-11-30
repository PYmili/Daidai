export const CARGO_BLOCK_START = '# >>> daidai cargo mirror >>>'
export const CARGO_BLOCK_END = '# <<< daidai cargo mirror <<<'

function normalizeNewlines(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function trimTrailingNewlines(raw: string): string {
  return raw.replace(/\n+$/, '')
}

export function readNpmRegistry(raw: string | null): string | null {
  if (raw === null) {
    return null
  }

  const match = normalizeNewlines(raw).match(/^\s*registry\s*=\s*(.+?)\s*$/m)
  if (match?.[1] === undefined) {
    return null
  }

  return match[1].replace(/^['"]|['"]$/g, '')
}

export function setNpmRegistry(raw: string | null, value: string): string {
  const lines = normalizeNewlines(raw ?? '')
    .split('\n')
    .filter((line) => !/^\s*registry\s*=/i.test(line))
    .filter((line, index, all) => !(line === '' && index === all.length - 1))

  lines.push(`registry=${value}`)

  return `${lines.join('\n')}\n`
}

export function readPipIndexUrl(raw: string | null): string | null {
  if (raw === null) {
    return null
  }

  let section = ''

  for (const line of normalizeNewlines(raw).split('\n')) {
    const trimmed = line.trim()
    const sectionMatch = trimmed.match(/^\[([^\]]+)\]$/)
    if (sectionMatch?.[1] !== undefined) {
      section = sectionMatch[1].trim().toLocaleLowerCase('en-US')
      continue
    }

    if (section !== 'global') {
      continue
    }

    const match = trimmed.match(/^index-url\s*=\s*(.+)$/i)
    if (match?.[1] !== undefined) {
      return match[1].trim()
    }
  }

  return null
}

export function setPipIndexUrl(raw: string | null, value: string): string {
  const lines = normalizeNewlines(raw ?? '').split('\n')
  const globalIndex = lines.findIndex(
    (line) => line.trim().toLocaleLowerCase('en-US') === '[global]'
  )

  if (globalIndex === -1) {
    const body = trimTrailingNewlines(lines.join('\n'))
    return `${body === '' ? '' : `${body}\n\n`}[global]\nindex-url = ${value}\n`
  }

  let endIndex = lines.length
  for (let index = globalIndex + 1; index < lines.length; index += 1) {
    if (/^\s*\[[^\]]+\]\s*$/.test(lines[index] ?? '')) {
      endIndex = index
      break
    }
  }

  const globalLines = lines.slice(globalIndex + 1, endIndex)
  const keyIndex = globalLines.findIndex((line) => /^\s*index-url\s*=/i.test(line))

  if (keyIndex === -1) {
    globalLines.push(`index-url = ${value}`)
  } else {
    globalLines[keyIndex] = `index-url = ${value}`
  }

  return [...lines.slice(0, globalIndex + 1), ...globalLines, ...lines.slice(endIndex)].join('\n')
}

export function stripCargoManagedBlock(raw: string | null): string {
  if (raw === null) {
    return ''
  }

  const text = normalizeNewlines(raw)
  const start = text.indexOf(CARGO_BLOCK_START)

  if (start === -1) {
    return text
  }

  const end = text.indexOf(CARGO_BLOCK_END, start)
  const afterEnd = end === -1 ? text.length : end + CARGO_BLOCK_END.length

  return `${text.slice(0, start)}${text.slice(afterEnd)}`
}

export function hasForeignCargoSource(raw: string | null): boolean {
  return /(^|\n)\s*\[source\.[^\]]+\]/.test(stripCargoManagedBlock(raw))
}

export function readCargoMirror(raw: string | null): string | null {
  if (raw === null) {
    return null
  }

  const text = normalizeNewlines(raw)
  const start = text.indexOf(CARGO_BLOCK_START)
  const end = text.indexOf(CARGO_BLOCK_END, start)

  if (start === -1 || end === -1) {
    return null
  }

  const block = text.slice(start, end)
  const match = block.match(/^\s*registry\s*=\s*(.+?)\s*$/m)

  return match?.[1]?.replace(/^['"]|['"]$/g, '') ?? null
}

export function setCargoMirror(raw: string | null, value: string): string {
  const stripped = trimTrailingNewlines(stripCargoManagedBlock(raw)).trimEnd()

  if (value === '') {
    return `${stripped}${stripped === '' ? '' : '\n'}`
  }

  if (hasForeignCargoSource(stripped)) {
    throw new Error('检测到 Daidai 管理块之外的 [source.*] 配置；为避免覆盖自定义源，已拒绝写入。')
  }

  const block = [
    CARGO_BLOCK_START,
    '[source.crates-io]',
    'replace-with = "daidai-mirror"',
    '',
    '[source.daidai-mirror]',
    `registry = "${value}"`,
    CARGO_BLOCK_END
  ].join('\n')

  return `${stripped === '' ? '' : `${stripped}\n\n`}${block}\n`
}

export function readGoProxy(raw: string | null): string | null {
  if (raw === null) {
    return null
  }

  const match = normalizeNewlines(raw).match(/^\s*GOPROXY\s*=\s*(.*?)\s*$/m)
  return match?.[1] ?? null
}

export function setGoProxy(raw: string | null, value: string): string {
  const lines = normalizeNewlines(raw ?? '')
    .split('\n')
    .filter((line) => !/^\s*GOPROXY\s*=/i.test(line))

  lines.push(`GOPROXY=${value}`)

  return `${lines.filter((line) => line !== '').join('\n')}\n`
}
