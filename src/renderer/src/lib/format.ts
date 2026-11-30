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

function toDate(iso: string): Date | null {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatLogTime(iso: string): string {
  const date = toDate(iso)
  if (date === null) {
    return iso
  }

  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(date)
}

export function formatDate(iso: string): string {
  const date = toDate(iso)
  if (date === null) {
    return iso
  }

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
}

export function formatDateTime(iso: string): string {
  const date = toDate(iso)
  if (date === null) {
    return iso
  }

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date)
}
