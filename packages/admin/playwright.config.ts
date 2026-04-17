import { defineConfig } from '@playwright/test';

/**
 * Playwright config for @aip/admin E2E smoke tests.
 *
 * The test mutates shared Supabase state (wipes admins + invite_codes) so we
 * serialize with `fullyParallel: false`. The webServer block boots the admin
 * dev server on :3002 and lets us reuse an existing dev server locally.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: process.env.CI ? 'list' : 'line',
  use: {
    baseURL: 'http://localhost:3002',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'pnpm dev',
    // /login is always 200-able: unauthenticated users end up there via the
    // middleware redirect, so it's a safe readiness probe.
    url: 'http://localhost:3002/login',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
