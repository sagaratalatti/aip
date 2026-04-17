import { test, expect } from '@playwright/test';
import { TOTP, Secret } from 'otpauth';

import { bootstrapCode, seedBootstrapState } from './fixtures';

/**
 * Generate a 6-digit TOTP from a base32 secret using the admin's production
 * defaults (digits=6, period=30, algorithm=SHA1).
 */
function totpFromSecret(base32: string): string {
  return new TOTP({
    secret: Secret.fromBase32(base32),
    digits: 6,
    period: 30,
    algorithm: 'SHA1',
  }).generate();
}

const ADMIN_EMAIL = `e2e+${Date.now()}@example.com`;
const ADMIN_PASSWORD = 'correct-horse-battery-staple-42';

test.beforeAll(async () => {
  await seedBootstrapState();
});

test('bootstrap invite -> setup 2FA -> dashboard -> logout -> login -> verify 2FA', async ({
  page,
}) => {
  // ── 1. Accept the bootstrap invite ─────────────────────────────────────────
  await page.goto(`/invite?code=${encodeURIComponent(bootstrapCode())}`);

  await expect(page.getByRole('heading', { name: /accept invitation/i })).toBeVisible();

  // The code field is prefilled from the URL query; overwrite defensively.
  await page.getByLabel(/invite code/i).fill(bootstrapCode());
  await page.getByLabel(/email/i).fill(ADMIN_EMAIL);
  await page.getByLabel(/password/i).fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /create account/i }).click();

  // ── 2. Land on /setup-2fa and read the base32 secret ───────────────────────
  await page.waitForURL(/\/setup-2fa$/);
  await expect(
    page.getByRole('heading', { name: /set up two-factor authentication/i }),
  ).toBeVisible();

  // The setup page renders the secret as <p class="font-mono …">{secret}</p>.
  // Match by class so we don't collide with the backup-codes <li>s (which also
  // use font-mono but only appear on a later step).
  const secretLocator = page.locator('p.font-mono').first();
  await expect(secretLocator).toBeVisible();
  const secret = (await secretLocator.innerText()).trim();
  expect(secret).toMatch(/^[A-Z2-7]+$/); // base32 alphabet

  // ── 3. Submit the first TOTP ───────────────────────────────────────────────
  await page.getByLabel(/verification code/i).fill(totpFromSecret(secret));
  await page.getByRole('button', { name: /verify & enable 2fa/i }).click();

  // ── 4. Backup codes screen ─────────────────────────────────────────────────
  await expect(
    page.getByRole('heading', { name: /save your backup codes/i }),
  ).toBeVisible();
  await page.getByLabel(/i have saved these codes/i).check();
  await page.getByRole('button', { name: /continue to dashboard/i }).click();

  // ── 5. Dashboard ──────────────────────────────────────────────────────────
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.getByRole('heading', { name: /protocol overview/i })).toBeVisible();

  // ── 6. Sign out ───────────────────────────────────────────────────────────
  await page.getByRole('button', { name: /sign out/i }).click();
  await page.waitForURL(/\/login$/);

  // ── 7. Log back in with the same credentials ──────────────────────────────
  await page.getByLabel(/email/i).fill(ADMIN_EMAIL);
  await page.getByLabel(/password/i).fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();

  // ── 8. 2FA gate on /verify-2fa ────────────────────────────────────────────
  await page.waitForURL(/\/verify-2fa$/);
  await expect(
    page.getByRole('heading', { name: /two-factor verification/i }),
  ).toBeVisible();

  // Generate a fresh TOTP right before submit so we don't bleed into the next
  // step window. The admin's replay defense (migration 0007) records the step
  // number — submitting the same code twice would fail, but the first submit
  // of this fresh code is fine.
  await page.getByLabel(/6-digit code/i).fill(totpFromSecret(secret));
  await page.getByRole('button', { name: /^verify$/i }).click();

  // ── 9. Back on the dashboard ──────────────────────────────────────────────
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.getByRole('heading', { name: /protocol overview/i })).toBeVisible();
});
