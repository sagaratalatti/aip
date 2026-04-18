import { test, expect } from '@playwright/test';

test('disputes page lists tabs', async ({ page }) => {
  await page.goto('/disputes');
  await expect(page.getByRole('heading', { name: 'Disputes' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Open' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Resolved' })).toBeVisible();
});
