import { expect, test } from '@playwright/test';
import { selectByText, signIn, signOut } from './helpers';

test('a signed-out visitor lands on listings with the CasaSettle logo and no Browse rentals link', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForURL('**/listings');
  await expect(page.getByRole('heading', { name: 'Available rentals' })).toBeVisible();
  await expect(page.getByRole('link', { name: /CasaSettle/ })).toBeVisible();
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'Browse rentals' }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: /CasaSettle/ }).click();
  await page.waitForURL('**/listings');
});

test('a visitor books a showing and can cancel it', async ({ page }) => {
  await page.goto('/calendar');
  await expect(page.getByRole('heading', { name: 'Showing calendars' })).toBeVisible();
  await page.getByRole('link', { name: 'Open showing calendar' }).first().click();
  await expect(page.getByRole('heading', { name: 'Showing calendar', exact: true })).toBeVisible();

  await page.locator('select[name="slot"]').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('button', { name: 'Confirm 30-minute showing' })).toBeVisible();

  await page.getByLabel('Your name').fill('Visitor One');
  await page.getByLabel('Email').fill('visitor.one@e2e.test');
  await page.getByLabel('Password (for new accounts)').fill('password123');
  await page.getByLabel('Phone (optional)').fill('+1 212 555 0199');
  await page.getByRole('button', { name: 'Confirm 30-minute showing' }).click();

  await page.waitForURL(/\/appointments\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Your showing' })).toBeVisible();
  await expect(page.getByText('Confirmed')).toBeVisible();

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Cancel showing' }).click();
  await expect(page.getByText('Your showing has been cancelled. Check your email.')).toBeVisible();
});

test('a tenant applies with a chosen applicant profile and the owner approves it', async ({
  page,
}) => {
  await signIn(page, 'tenant@rental.test');
  await page.waitForURL('**/portal');

  const pdf = {
    name: 'document.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 CasaSettle test document'),
  };

  await page.getByRole('link', { name: 'Applicant profiles' }).click();
  await page.waitForURL('**/portal/applicant-profiles');
  await expect(page.getByLabel('First name')).toHaveValue('Alice');
  await expect(page.getByLabel('Last name')).toHaveValue('Chen');
  await page.getByLabel('Current address').fill('100 Previous Street');
  await page.getByLabel('Employer').fill('Acme Corp');
  await page.getByLabel('Monthly income').fill('6500.00');
  await page.getByLabel('Pay stub').setInputFiles(pdf);
  await page.getByLabel('Government ID').setInputFiles(pdf);
  await page.getByLabel('Credit report').setInputFiles(pdf);
  await page.getByRole('button', { name: 'Create applicant profile' }).click();
  await expect(page.getByText('Applicant profile created.')).toBeVisible();

  await page.getByLabel('First name').fill('Alice');
  await page.getByLabel('Last name').fill('Applicant');
  await page.getByLabel('Phone').fill('+1 212 555 0123');
  await page.getByLabel('Has pets').selectOption('true');
  await page.getByLabel('Co-residents').fill('Bob Chen');
  await page.getByLabel('Current address').fill('200 New Street');
  await page.getByLabel('Employer').fill('Beta Corp');
  await page.getByLabel('Monthly income').fill('7500.00');
  await page.getByLabel('Pay stub').setInputFiles(pdf);
  await page.getByLabel('Government ID').setInputFiles(pdf);
  await page.getByLabel('Credit report').setInputFiles(pdf);
  await page.getByRole('button', { name: 'Create applicant profile' }).click();
  await expect(page.getByText('Saved profiles (2)')).toBeVisible();
  await expect(page.getByTitle('Preview Pay stub').first()).toBeVisible();
  await expect(page.getByTitle('Preview Government ID').first()).toBeVisible();
  await expect(page.getByTitle('Preview Credit report').first()).toBeVisible();

  await page.goto('/listings');
  await page
    .locator('section')
    .filter({ hasText: 'Maple Court' })
    .getByRole('link', { name: 'View details' })
    .click();
  await page.getByRole('link', { name: 'Apply' }).first().click();
  await page.waitForURL(/\/apply\/.+/);
  await selectByText(page, 'Applicant profile', 'Alice Applicant');
  await expect(page.getByLabel('First name')).toHaveValue('Alice');
  await expect(page.getByLabel('Last name')).toHaveValue('Applicant');
  await expect(page.getByLabel('Has pets')).toHaveValue('true');
  await expect(page.getByLabel('Co-residents')).toHaveValue('Bob Chen');
  await expect(page.getByLabel('Current address')).toHaveValue('200 New Street');

  await page.getByRole('button', { name: 'Submit application' }).click();
  await page.waitForURL(/\/my-applications/);
  await expect(page.getByText('Application submitted')).toBeVisible();
  await expect(page.getByText('Maple Court').first()).toBeVisible();

  await page.goto('/portal');
  await signOut(page);

  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');
  await page.goto('/applications');
  await page.getByRole('link', { name: 'Alice Applicant' }).click();
  await expect(page.getByRole('heading', { name: 'Alice Applicant' })).toBeVisible();
  await expect(page.getByText('Pay stub')).toBeVisible();
  await expect(page.getByText('Credit report')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download' })).toHaveCount(3);
  await expect(page.getByText('Has pets')).toBeVisible();
  await expect(page.getByText('Yes', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Bob Chen')).toBeVisible();

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Approve application' }).click();
  await expect(page.getByText('Application approved and a draft lease was created.')).toBeVisible();
  await expect(page.getByText('approved', { exact: true }).first()).toBeVisible();
});

test('a realtor manages slots only for assigned properties', async ({ page }) => {
  await signIn(page, 'realtor@rental.test');
  await page.waitForURL('**/realtor');
  await expect(page.locator('select[name="propertyId"]')).toContainText('Maple Court');
  await expect(page.getByText('Rita Realtor').first()).toBeVisible();

  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Date').fill(tomorrow);
  await page.getByLabel('From', { exact: true }).fill('14:00');
  await page.getByLabel('To', { exact: true }).fill('15:00');
  await page.getByRole('button', { name: 'Create 30-minute slots' }).click();
  await expect(page.getByText(/showing slot\(s\) added|showing slots added/)).toBeVisible();
});

test('an admin can open the platform console', async ({ page }) => {
  await signIn(page, 'admin2@rental.test');
  await page.waitForURL('**/admin');
  await expect(page.getByRole('heading', { name: 'Platform administration' })).toBeVisible();
});

test('owner and tenant share an email-style message thread', async ({ page }) => {
  const subject = 'E2E: lease renewal question';
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');
  await page.goto('/messages');
  await selectByText(page, 'Recipient', 'Alice Chen');
  await page.getByLabel('Subject').fill(subject);
  await page.getByLabel('Message').fill('Hello Alice, your lease renewal is ready.');
  await page.getByRole('button', { name: 'Send to everyone' }).click();
  await page.waitForURL(/\/messages\/[^/]+$/);
  const path = new URL(page.url()).pathname;
  await expect(page.getByText('Message sent to everyone in the conversation.')).toBeVisible();

  await signOut(page);

  await signIn(page, 'tenant@rental.test');
  await page.waitForURL('**/portal');
  await page.goto('/portal/messages');
  await page.getByRole('link', { name: subject }).click();
  await page.waitForURL(/\/portal\/messages\/[^/]+$/);
  await expect(page.getByText('Hello Alice, your lease renewal is ready.')).toBeVisible();
  await page.getByLabel('Message').fill('Thanks, I will review it tonight.');
  await page.getByRole('button', { name: 'Reply to all participants' }).click();
  await expect(page.getByText('Reply sent to all participants.')).toBeVisible();

  await signOut(page);

  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');
  await page.goto(path);
  await expect(page.getByText('Thanks, I will review it tonight.')).toBeVisible();
});
