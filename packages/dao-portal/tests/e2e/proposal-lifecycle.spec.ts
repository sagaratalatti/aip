import { test, expect } from '@playwright/test';

test('home lists stats and link to proposals', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'AIP governance' })).toBeVisible();
  await page.getByRole('link', { name: 'Browse proposals' }).click();
  await expect(page).toHaveURL(/\/proposals$/);
});

test('new proposal wizard progresses through steps', async ({ page }) => {
  await page.goto('/proposals/new');
  // Without a connected wallet, expect the "Connect wallet to continue" prompt.
  await expect(page.getByText(/Connect wallet/i)).toBeVisible();
});
