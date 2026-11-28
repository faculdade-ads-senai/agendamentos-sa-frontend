import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './test/pwa',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5197',
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && node test/pwa/server.mjs',
    url: 'http://127.0.0.1:5197',
    reuseExistingServer: false,
    env: { VITE_API_BASE_URL: '', VITE_USE_MOCK: 'false' },
  },
})
