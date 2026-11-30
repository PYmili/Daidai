#!/usr/bin/env node
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const [titleFile, bodyFile] = process.argv.slice(2)

if (!titleFile || !bodyFile) {
  console.error('用法：node scripts/github/create-issue.mjs <title-file> <body-file>')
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

const response = await fetch('https://api.github.com/repos/PYmili/Daidai/issues', {
  method: 'POST',
  headers: {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    'x-github-api-version': '2022-11-28'
  },
  body: JSON.stringify({ title, body })
})

if (!response.ok) {
  console.error(`创建 Issue 失败：HTTP ${response.status}`)
  console.error(await response.text())
  process.exit(1)
}

const data = await response.json()
console.log(`已创建 Issue #${data.number}: ${data.html_url}`)
