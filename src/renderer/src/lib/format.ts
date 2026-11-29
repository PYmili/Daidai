export interface SizeParts {
  readonly value: string
  readonly unit: 'MB' | 'GB'
}

export function formatSizeParts(mb: number): SizeParts {
  if (mb >= 1024) {
    return { value: (mb / 1024).toFixed(1), unit: 'GB' }
  }

  return { value: String(mb), unit: 'MB' }
}

export function formatSize(mb: number): string {
  const parts = formatSizeParts(mb)

  return `${parts.value} ${parts.unit}`
}
