// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { SOFTWARE_CATALOG, findSoftwareItem } from './catalog'
import type { DetectionEvidence } from './environment-scan'
import {
  DETECTION_RULES,
  containsNameToken,
  detectionRuleFor,
  detectionSourceDescription,
  detectionSourceLabel,
  detectionSourcePriority,
  matchesDetectedName,
  matchesDetectedPublisher,
  normalizeDetectionName,
  primaryDetectionEvidence,
  sortDetectionEvidence,
  type ResolvedDetectionRule
} from './detection'

function ruleFor(itemId: string): ResolvedDetectionRule {
  const item = findSoftwareItem(itemId)

  if (item === undefined) {
    throw new Error(`软件目录缺少条目：${itemId}`)
  }

  return detectionRuleFor(item)
}

describe('detection name normalization', () => {
  it('normalizes case, trademarks, punctuation and diacritics', () => {
    expect(normalizeDetectionName('  Microsoft® Visual Studio Code™ (User) ')).toBe(
      'microsoft visual studio code user'
    )
    expect(normalizeDetectionName('Café+')).toBe('cafe')
    expect(normalizeDetectionName('数据库 客户端')).toBe('数据库 客户端')
  })

  it('matches whole token sequences only', () => {
    expect(containsNameToken('visual studio code', 'visual studio code')).toBe(true)
    expect(containsNameToken('microsoft visual studio code user', 'visual studio code')).toBe(true)
    expect(containsNameToken('visual studio code', 'code')).toBe(true)
    expect(containsNameToken('visualstudio code', 'visual studio')).toBe(false)
    expect(containsNameToken('codeeditor', 'code')).toBe(false)
    expect(containsNameToken('', 'code')).toBe(false)
  })
})

describe('detection name matching', () => {
  it('matches VS Code stable but excludes Insiders', () => {
    const rule = ruleFor('vscode')

    expect(
      matchesDetectedName(
        'Microsoft Visual Studio Code (User)',
        rule.uninstallNames,
        rule.uninstallExcludes
      )
    ).toBe(true)
    expect(
      matchesDetectedName(
        'Microsoft Visual Studio Code Insiders',
        rule.uninstallNames,
        rule.uninstallExcludes
      )
    ).toBe(false)
  })

  it('excludes sibling MySQL products from MySQL Server', () => {
    const rule = ruleFor('mysql')

    expect(
      matchesDetectedName('MySQL Server 8.0', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(true)

    for (const name of [
      'MySQL Shell',
      'MySQL Installer',
      'MySQL Installer - Community',
      'MySQL Workbench 8.0 CE',
      'MySQL Router 8.0'
    ]) {
      expect(matchesDetectedName(name, rule.uninstallNames, rule.uninstallExcludes)).toBe(false)
    }
  })

  it('excludes MongoDB Compass from MongoDB Server', () => {
    const rule = ruleFor('mongodb')

    expect(
      matchesDetectedName('MongoDB Server 8.0', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(true)
    expect(
      matchesDetectedName(
        'MongoDB 4.2.8 2008R2Plus SSL (64 bit)',
        rule.uninstallNames,
        rule.uninstallExcludes
      )
    ).toBe(true)
    expect(
      matchesDetectedName('MongoDB Compass', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(false)
    expect(matchesDetectedName('MongoDB Shell', rule.uninstallNames, rule.uninstallExcludes)).toBe(
      false
    )
    expect(
      matchesDetectedName('MongoDB Atlas CLI', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(false)
  })

  it('matches Redis MSI and excludes RedisInsight', () => {
    const rule = ruleFor('redis')

    expect(matchesDetectedName('Redis', rule.uninstallNames, rule.uninstallExcludes)).toBe(true)
    expect(matchesDetectedName('Redis Insight', rule.uninstallNames, rule.uninstallExcludes)).toBe(
      false
    )
    expect(matchesDetectedName('RedisInsight', rule.uninstallNames, rule.uninstallExcludes)).toBe(
      false
    )
  })

  it('does not match sibling tools with shared name tokens', () => {
    expect(
      matchesDetectedName(
        'DB Browser for SQLite',
        ruleFor('sqlite').uninstallNames,
        ruleFor('sqlite').uninstallExcludes
      )
    ).toBe(false)
    expect(
      matchesDetectedName(
        'Git Extensions',
        ruleFor('git').uninstallNames,
        ruleFor('git').uninstallExcludes
      )
    ).toBe(false)
    expect(
      matchesDetectedName(
        'JDK Mission Control',
        ruleFor('java').uninstallNames,
        ruleFor('java').uninstallExcludes
      )
    ).toBe(false)
    expect(
      matchesDetectedName(
        'PostgreSQL Unicode(x64)',
        ruleFor('postgresql').uninstallNames,
        ruleFor('postgresql').uninstallExcludes
      )
    ).toBe(false)
  })

  it('does not conflate Windows PowerShell with PowerShell 7', () => {
    const rule = ruleFor('powershell')

    expect(
      matchesDetectedName('PowerShell 7-x64', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(true)
    expect(
      matchesDetectedName('Windows PowerShell', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(false)
    expect(
      matchesDetectedName('Windows PowerShell ISE', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(false)
  })

  it('does not conflate Windows Notepad with Notepad++', () => {
    const rule = ruleFor('notepadpp')

    expect(
      matchesDetectedName('Notepad++ (64-bit x64)', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(true)
    expect(
      matchesDetectedName('Windows Notepad', rule.uninstallNames, rule.uninstallExcludes)
    ).toBe(false)
  })
})

describe('publisher matching', () => {
  it('requires publishers for short names and accepts token boundaries', () => {
    expect(matchesDetectedPublisher('Voidtools', ['voidtools'])).toBe(true)
    expect(matchesDetectedPublisher('Anysphere, Inc.', ['anysphere'])).toBe(true)
    expect(matchesDetectedPublisher('Microsoft Corporation', ['anysphere'])).toBe(false)
    expect(matchesDetectedPublisher(null, ['voidtools'])).toBe(false)
    expect(matchesDetectedPublisher(null, [])).toBe(true)
  })
})

describe('detection rules', () => {
  it('keys every rule by an existing catalog item', () => {
    const catalogIds = new Set(SOFTWARE_CATALOG.map((item) => item.id))

    for (const key of Object.keys(DETECTION_RULES)) {
      expect(catalogIds.has(key)).toBe(true)
    }
  })

  it('keeps Node LTS/Current from matching uninstall registry entries', () => {
    for (const itemId of ['node-lts', 'node-current']) {
      const rule = ruleFor(itemId)

      expect(rule.uninstallNames).toEqual([])
      expect(matchesDetectedName('Node.js', rule.uninstallNames, rule.uninstallExcludes)).toBe(
        false
      )
    }
  })

  it('keeps shared-probe items out of Windows executable matching', () => {
    expect(ruleFor('node-lts').executables).toEqual([])
    expect(ruleFor('node-current').executables).toEqual([])
  })

  it('configures Appx package mappings for verified catalog items', () => {
    expect(ruleFor('windows-terminal').appxNames).toEqual(['Microsoft.WindowsTerminal'])
    expect(ruleFor('powershell').appxNames).toEqual(['Microsoft.PowerShell'])
    expect(ruleFor('vscode').appxNames).toEqual(['Microsoft.VisualStudioCode'])
    expect(ruleFor('python').appxPrefixes).toEqual(['PythonSoftwareFoundation.Python.'])
    expect(ruleFor('sqlite').appxNames).toEqual([])
    expect(ruleFor('sqlite').appxPrefixes).toEqual([])
  })

  it('labels Appx evidence as the current user store packages', () => {
    expect(detectionSourceLabel('appx')).toBe('Microsoft Store / Appx')
    expect(detectionSourceDescription('appx')).toBe('当前用户的 Appx/MSIX 包')
  })

  it('labels manual evidence as a user confirmation', () => {
    expect(detectionSourceLabel('manual')).toBe('手动标记')
    expect(detectionSourceDescription('manual')).toBe('用户在 Daidai 中手动确认')
    expect(detectionSourcePriority('manual')).toBeGreaterThan(detectionSourcePriority('known-path'))
  })

  it('orders sources from most to least authoritative', () => {
    const sources = [
      'package-manager',
      'uninstall-registry',
      'app-paths',
      'executable',
      'appx',
      'start-menu',
      'known-path',
      'manual'
    ] as const
    const priorities = sources.map((source) => detectionSourcePriority(source))

    expect(priorities).toEqual([...priorities].sort((left, right) => left - right))
    expect(new Set(priorities).size).toBe(sources.length)
  })

  it('deduplicates and prioritizes evidence', () => {
    const evidence: DetectionEvidence[] = [
      {
        source: 'known-path',
        provider: null,
        name: 'git.exe',
        version: null,
        path: 'C:\\Git\\git.exe',
        detail: null
      },
      {
        source: 'package-manager',
        provider: 'scoop',
        name: 'git',
        version: '2.50.1',
        path: null,
        detail: null
      },
      {
        source: 'package-manager',
        provider: 'scoop',
        name: 'git',
        version: '2.50.1',
        path: null,
        detail: null
      }
    ]

    const sorted = sortDetectionEvidence(evidence)

    expect(sorted).toHaveLength(2)
    expect(primaryDetectionEvidence(evidence)?.source).toBe('package-manager')
  })
})
