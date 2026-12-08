import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('owner adds and blocks showing times from the property calendar', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');
  await page.goto('/showings');

  const row = page.locator('tr').filter({ hasText: 'Maple Court' });
  await row.getByRole('link', { name: 'Manage calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Maple Court showings' })).toBeVisible();

  await page
    .getByRole('button', { name: /\+ Add slot/ })
    .first()
    .click();
  await expect(page.getByText('Showing slot added.')).toBeVisible();

  await page.locator('input[name="startTime"]').fill('18:00');
  await page.locator('input[name="endTime"]').fill('19:00');
  await page.getByLabel('Reason (optional)').fill('E2E blocked time');
  await page.getByRole('button', { name: 'Block this time' }).click();
  await expect(page.getByText('Time blocked. No showings can be added then.')).toBeVisible();
  await expect(page.getByText('E2E blocked time')).toBeVisible();

  await page.getByRole('button', { name: 'Remove block' }).click();
  await expect(page.getByText('Blocked time removed.')).toBeVisible();
});
