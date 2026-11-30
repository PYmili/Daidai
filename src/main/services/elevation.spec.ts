// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { parseScriptResult } from './elevation'

describe('parseScriptResult', () => {
  it('parses Windows PowerShell UTF-8 BOM result files', () => {
    expect(parseScriptResult('\uFEFF{"ok":false,"error":"package not found"}')).toEqual({
      ok: false,
      error: 'package not found'
    })
  })

  it('returns null for missing or invalid result files', () => {
    expect(parseScriptResult(null)).toBeNull()
    expect(parseScriptResult('')).toBeNull()
    expect(parseScriptResult('not json')).toBeNull()
  })
})
