import { expect, test } from '@playwright/test';
import { selectByText, signIn, signOut } from './helpers';

test.describe.configure({ mode: 'serial' });

const PROPERTY = 'E2E Court';
const UNIT_LABEL = '1';
const TENANT = 'E2E Tenant';
const TENANT_EMAIL = 'e2e.tenant@example.test';
const RENT = '1000.00';

const now = new Date();
const thisMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
const startDate = `${thisMonth}-01`;
const endDate = `${now.getUTCFullYear() + 1}-12-31`;

test('owner adds a property and a unit', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/properties');
  await page.getByLabel('Property name').fill(PROPERTY);
  await page.getByLabel('Street address').fill('1 Test Way');
  await page.getByLabel('City').fill('Shanghai');
  await page.getByLabel('Region / state').fill('Shanghai');
  await page.getByLabel('Postal code').fill('200000');
  await page.getByRole('button', { name: 'Add property' }).click();

  await expect(page.getByText('Property created.')).toBeVisible();
  await page.getByRole('link', { name: PROPERTY, exact: true }).click();

  await page.getByLabel('Label').fill(UNIT_LABEL);
  await page.getByLabel('Bedrooms').fill('2');
  await page.getByLabel('Bathrooms').fill('1');
  await page.getByLabel('Monthly rent').fill(RENT);
  await page.getByRole('button', { name: 'Add unit' }).click();

  await expect(page.getByText('Unit added.')).toBeVisible();
  await expect(page.getByRole('heading', { name: `${PROPERTY}` })).toBeVisible();
  await expect(page.getByText('Available').first()).toBeVisible();
});

test('admin verifies the new property', async ({ page }) => {
  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');
  const row = page.getByRole('row', { name: new RegExp(PROPERTY) });
  await row.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Property verified.')).toBeVisible();
  await signOut(page);
});

test('owner invites a tenant who accepts the link', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/tenants');
  await page.getByLabel('Tenant email').fill(TENANT_EMAIL);
  await page.getByRole('button', { name: 'Create invitation link' }).click();

  await expect(page.getByText(/Share this invitation link:/)).toBeVisible();
  const invitePath = (await page.locator('code').first().innerText()).trim();
  expect(invitePath).toMatch(/^\/accept-invitation\//);

  await signOut(page);

  await page.goto(invitePath);
  await page.getByLabel('Your name').fill(TENANT);
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await page.waitForURL('**/portal');

  await signOut(page);

  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');
  await page.goto('/tenants');
  await expect(page.getByRole('link', { name: TENANT, exact: true })).toBeVisible();
});

test('owner creates, activates, and bills a lease', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/leases');
  await selectByText(page, 'Unit', `${PROPERTY} · ${UNIT_LABEL}`);
  await selectByText(page, 'Tenant', TENANT);
  await page.getByLabel('Monthly rent').fill(RENT);
  await page.getByLabel('Security deposit').fill(RENT);
  await page.getByLabel('Start date').fill(startDate);
  await page.getByLabel('End date').fill(endDate);
  await page.getByRole('button', { name: 'Create draft' }).click();

  await page.waitForURL(/\/leases\/[a-z0-9]+/);
  await expect(page.getByText('Draft lease created.')).toBeVisible();
  await expect(page.getByText('Draft', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Activate lease' }).click();
  await expect(page.getByText('Lease activated and unit occupied.')).toBeVisible();

  await page.goto(`/rent?month=${thisMonth}`);
  await page.getByRole('button', { name: `Generate for ${thisMonth}` }).click();
  await expect(page.getByText(/Charge generation finished:/)).toBeVisible();

  const row = page.getByRole('row', { name: new RegExp(TENANT) });
  await expect(row).toBeVisible();
  await row.getByRole('link', { name: TENANT }).click();

  await expect(page.getByRole('heading', { name: `Charge · ${TENANT}` })).toBeVisible();
  await page.getByRole('button', { name: 'Record payment' }).click();

  await expect(page.getByText('Payment recorded.')).toBeVisible();
  await expect(page.getByText('This charge is fully paid. No balance remains.')).toBeVisible();
  await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible();
});

test('owner sees the new unit as occupied', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/properties');
  await page.getByRole('link', { name: PROPERTY, exact: true }).click();

  const unitRow = page.getByRole('row', { name: new RegExp(`${UNIT_LABEL}.*2 bd`) });
  await expect(unitRow).toContainText('Occupied');
  await expect(unitRow).toContainText(TENANT);
});

test('owner manages maintenance for a self-occupied home', async ({ page }) => {
  const description = 'E2E home: the bathroom tap is dripping';
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/home');
  await expect(page.getByRole('heading', { name: 'My home' })).toBeVisible();
  await expect(page.getByText('My Home').first()).toBeVisible();

  await page.getByLabel('Property').selectOption({ label: 'My Home' });
  await page.getByLabel('Category').selectOption('Plumbing');
  await page.getByLabel('What is wrong?').fill(description);
  await page.getByRole('button', { name: 'Submit request' }).click();

  await page.waitForURL(/\/maintenance\/[a-z0-9]+/);
  await expect(page.getByText('Request created.')).toBeVisible();
  await expect(page.getByText('Reported by the property owner')).toBeVisible();

  const createWorkOrder = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Create a work order', exact: true }) });
  await createWorkOrder
    .getByLabel('Assign to')
    .selectOption({ label: 'Vic Vendor · Vic Plumbing Co.' });
  await createWorkOrder.getByLabel('Scheduled date').fill(new Date().toISOString().slice(0, 10));
  await createWorkOrder.getByRole('button', { name: 'Create and assign' }).click();
  await expect(page.getByText('Work order assigned.')).toBeVisible();

  await page.getByRole('link', { name: 'Back to my home' }).click();
  await page.waitForURL('**/home');
  await expect(page.getByText(/bathroom tap is dripping/)).toBeVisible();

  await page.goto('/maintenance');
  await expect(page.getByText(/bathroom tap is dripping/)).toHaveCount(0);
});
