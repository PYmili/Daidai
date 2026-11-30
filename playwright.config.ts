import { defineConfig } from '@playwright/test'

const isCi = process.env.CI === 'true'

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: false,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 30_000
  },
  globalTimeout: 10 * 60_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
})
