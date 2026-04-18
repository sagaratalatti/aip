import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:3003', trace: 'retain-on-failure' },
  webServer: {
    command: 'pnpm dev',
    port: 3003,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
