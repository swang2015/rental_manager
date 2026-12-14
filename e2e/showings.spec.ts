import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('owner blocks recurring unavailable time from the property calendar', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');
  await page.goto('/showings');

  const row = page.locator('tr').filter({ hasText: 'Maple Court' });
  await row.getByRole('link', { name: 'Manage calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Maple Court showings' })).toBeVisible();

  const baseDate = await page.locator('input[name="date"]').inputValue();
  const repeatUntil = new Date(`${baseDate}T12:00:00Z`);
  repeatUntil.setUTCDate(repeatUntil.getUTCDate() + 14);

  await page.locator('input[name="startTime"]').fill('10:00');
  await page.locator('input[name="endTime"]').fill('11:00');
  await page.locator('select[name="recurrence"]').selectOption('WEEKLY');
  await page.locator('input[name="repeatUntil"]').fill(repeatUntil.toISOString().slice(0, 10));
  await page.getByLabel('Reason (optional)').fill('E2E blocked time');
  await page.getByRole('button', { name: 'Block this time' }).click();
  await expect(page.getByText('3 weekly blocked times added.')).toBeVisible();
  await expect(page.getByText('E2E blocked time')).toBeVisible();
  await expect(page.getByText('Weekly').first()).toBeVisible();

  await page.getByRole('button', { name: 'Remove series' }).click();
  await expect(page.getByText('3 recurring blocks removed.')).toBeVisible();
});

test('owner adds and removes a unit event from the property page', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');
  await page.goto('/properties');
  await page.getByRole('link', { name: 'Maple Court' }).first().click();

  const publicCard = page.locator('section').filter({ hasText: 'Public calendar' });
  await expect(publicCard.getByRole('link', { name: 'View public calendar' })).toHaveAttribute(
    'href',
    /\/calendar\//,
  );

  const eventsCard = page.locator('section').filter({ hasText: 'Unavailable time & events' });
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  await eventsCard.locator('input[name="title"]').fill('E2E inspection');
  await eventsCard.locator('input[name="date"]').fill(tomorrow);
  await eventsCard.locator('input[name="startTime"]').fill('10:00');
  await eventsCard.locator('input[name="endTime"]').fill('11:00');
  await eventsCard.getByRole('button', { name: 'Add unavailable time' }).click();
  await expect(page.getByText('Unit event added.')).toBeVisible();
  await expect(page.getByText('E2E inspection')).toBeVisible();

  await eventsCard.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Unit event removed.')).toBeVisible();
});

test('owner changes availability only for an unrented property', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/properties');
  await page.getByRole('link', { name: 'Harbor View' }).first().click();
  const statusCard = page.locator('section').filter({ hasText: 'Availability' }).last();
  await statusCard.getByRole('button', { name: 'Mark off-market' }).click();
  await expect(page.getByText('Property marked off-market.')).toBeVisible();
  await expect(statusCard.getByText('Off-market', { exact: true }).first()).toBeVisible();
  await statusCard.getByRole('button', { name: 'Mark available' }).click();
  await expect(page.getByText('Property marked available.')).toBeVisible();

  await page.goto('/properties');
  await page.getByRole('link', { name: 'Maple Court' }).first().click();
  await expect(page.getByText('Rented', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark off-market' })).toHaveCount(0);
  await expect(
    page.getByText('Availability is locked while there is an active tenant'),
  ).toBeVisible();
});
