#!/usr/bin/env node
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const [head, base, titleFile, bodyFile] = process.argv.slice(2)

if (!head || !base || !titleFile || !bodyFile) {
  console.error('用法：node scripts/github/create-pr.mjs <head> <base> <title-file> <body-file>')
  process.exit(1)
}

function readToken() {
  const file = join(process.cwd(), '.env.local')
  const lines = readFileSync(file, 'utf8').split(/\r?\n/)
  const line = lines.find((entry) => /^\s*(?:export\s+)?GITHUB_TOKEN\s*=/.test(entry))

  if (!line) {
    throw new Error('.env.local 中缺少 GITHUB_TOKEN')
  }

  const raw = line.replace(/^\s*(?:export\s+)?GITHUB_TOKEN\s*=\s*/, '').trim()
  const value = raw.replace(/^(['"])(.*)\1$/, '$2')
  if (value === '') {
    throw new Error('GITHUB_TOKEN 为空')
  }

  return value
}

const token = readToken()
const title = readFileSync(titleFile, 'utf8').trim()
const body = readFileSync(bodyFile, 'utf8')
const api = 'https://api.github.com/repos/PYmili/Daidai'

async function github(path, init = {}) {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': '2022-11-28',
      ...(init.headers ?? {})
    }
  })

  const text = await response.text()
  const data = text === '' ? null : JSON.parse(text)
  return { response, data }
}

const existing = await github(`/pulls?state=open&head=PYmili:${encodeURIComponent(head)}`)
if (existing.response.ok && Array.isArray(existing.data) && existing.data.length > 0) {
  const pr = existing.data[0]
  console.log(`已存在 PR #${pr.number}: ${pr.html_url}`)
  process.exit(0)
}

const created = await github('/pulls', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ title, head, base, body, draft: false })
})

if (!created.response.ok) {
  console.error(`创建 PR 失败：HTTP ${created.response.status}`)
  console.error(JSON.stringify(created.data, null, 2))
  process.exit(1)
}

console.log(`已创建 PR #${created.data.number}: ${created.data.html_url}`)
