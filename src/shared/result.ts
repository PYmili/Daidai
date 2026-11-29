export interface AppError {
  readonly code: string
  readonly message: string
  readonly details?: string
}

export type Result<T> =
  { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: AppError }
