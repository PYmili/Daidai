#!/usr/bin/env node
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ref = process.argv[2] ?? 'HEAD'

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
const api = 'https://api.github.com/repos/PYmili/Daidai'

async function github(path) {
  const response = await fetch(`${api}${path}`, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': '2022-11-28'
    }
  })
  const text = await response.text()
  return { response, data: text === '' ? null : JSON.parse(text) }
}

const commit = await github(`/commits/${encodeURIComponent(ref)}`)
if (!commit.response.ok) {
  console.error(`读取提交失败：HTTP ${commit.response.status}`)
  process.exit(1)
}

const sha = commit.data.sha
console.log(`提交：${sha.slice(0, 7)} ${commit.data.commit.message.split('\n')[0]}`)

const checks = await github(`/commits/${sha}/check-runs`)
if (checks.response.ok) {
  const runs = checks.data.check_runs ?? []
  if (runs.length === 0) {
    console.log('check-runs：暂无')
  } else {
    for (const run of runs) {
      console.log(`check-run  ${run.name}: ${run.status} / ${run.conclusion ?? '-'}`)
    }
  }
}

const runs = await github(`/actions/runs?head_sha=${sha}&per_page=10`)
if (runs.response.ok) {
  const items = runs.data.workflow_runs ?? []
  if (items.length === 0) {
    console.log('workflow-runs：暂无（可能还在排队）')
  } else {
    for (const run of items) {
      console.log(
        `workflow    ${run.name} #${run.run_number}: ${run.status} / ${run.conclusion ?? '-'}`
      )
      console.log(`            ${run.html_url}`)

      const jobs = await github(`/actions/runs/${run.id}/jobs`)
      if (jobs.response.ok) {
        for (const job of jobs.data.jobs ?? []) {
          const current = (job.steps ?? []).find((step) => step.status === 'in_progress')
          console.log(
            `  job       ${job.name}: ${job.status} / ${job.conclusion ?? '-'}${current ? ` · ${current.name}` : ''}`
          )
          for (const step of job.steps ?? []) {
            if (
              step.status === 'completed' &&
              step.conclusion !== 'success' &&
              step.conclusion !== 'skipped'
            ) {
              console.log(`    step    ${step.name}: ${step.status} / ${step.conclusion}`)
            }
            if (step.status === 'in_progress') {
              console.log(`    step    ${step.name}: ${step.status}`)
            }
          }
        }
      }
    }
  }
}
