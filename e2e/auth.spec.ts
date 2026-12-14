import { expect, test, type Page } from '@playwright/test';
import { signIn, signOut } from './helpers';

test('owner signs in and sees the dashboard', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await expect(page.getByRole('heading', { name: 'Operations dashboard' })).toBeVisible();
  await expect(page.getByText('Olivia Owner').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Occupancy', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vendors' })).toBeVisible();
});

test('an owner can switch to the tenant portal and back', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.locator('summary').filter({ hasText: 'Portals' }).click();
  await page.getByRole('link', { name: 'Tenant portal' }).click();
  await page.waitForURL('**/portal');
  await expect(page.getByRole('heading', { name: 'Hello, Olivia Owner' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Available rentals' })).toBeVisible();

  await page.locator('summary').filter({ hasText: 'Portals' }).click();
  await page.getByRole('link', { name: 'Owner workspace' }).click();
  await page.waitForURL('**/dashboard');
});

test('a wrong password is rejected with a generic message', async ({ page }) => {
  await signIn(page, 'owner@rental.test', 'not-the-password');

  await expect(page.getByText('The email or password is incorrect.')).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
});

test('a tenant lands on the portal', async ({ page }) => {
  await signIn(page, 'tenant@rental.test');
  await page.waitForURL('**/portal');

  await expect(page.getByRole('heading', { name: 'Hello, Alice Chen' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Maintenance', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vendors' })).toHaveCount(0);
});

test('a tenant cannot open the owner workspace', async ({ page }) => {
  await signIn(page, 'tenant@rental.test');
  await page.waitForURL('**/portal');

  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/portal$/);
});

test('a vendor lands on the work order queue', async ({ page }) => {
  await signIn(page, 'vendor@rental.test');
  await page.waitForURL('**/vendor');

  await expect(page.getByRole('heading', { name: 'Assigned work orders' })).toBeVisible();
  await expect(page.getByText('Vic Plumbing Co.', { exact: false }).first()).toBeVisible();
});

test('the platform administrator opens the console and any owner workspace', async ({ page }) => {
  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');

  await expect(page.getByRole('heading', { name: 'Platform administration' })).toBeVisible();
  await expect(page.getByText('Olivia Owner').first()).toBeVisible();

  await page.getByRole('button', { name: 'Open workspace' }).first().click();
  await page.waitForURL('**/dashboard');
  await expect(page.getByRole('link', { name: /CasaSettle Olivia Owner · Owner/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Platform admin' })).toBeVisible();
});

test("an administrator opens a user's tenant portal from registered accounts", async ({ page }) => {
  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');

  const row = page.getByRole('row', { name: /tenant@rental.test/ });
  await row.getByRole('button', { name: 'tenant@rental.test' }).click();
  await page.waitForURL('**/portal');
  await expect(page.getByRole('heading', { name: 'Hello, Alice Chen' })).toBeVisible();
  await expect(page.getByRole('link', { name: /CasaSettle Alice Chen/ })).toBeVisible();
  await expect(page.getByText('Standard user')).toHaveCount(0);

  await page.locator('summary').filter({ hasText: 'Portals' }).click();
  await page.getByRole('link', { name: 'Admin portal' }).click();
  await page.waitForURL('**/admin');

  await page.locator('summary').filter({ hasText: 'Portals' }).click();
  await page.getByRole('link', { name: 'Tenant portal' }).click();
  await page.waitForURL('**/portal');
  await expect(page.getByRole('heading', { name: 'Hello, Avery Admin' })).toBeVisible();
  await expect(page.getByRole('link', { name: /CasaSettle Avery Admin/ })).toBeVisible();
});

test("a superadmin sees a regular user's appointments, applications, and profile", async ({
  page,
}) => {
  const email = 'portal.target@e2e.test';
  await createAccount(page, 'Portal Target', email);

  await page.goto('/calendar');
  await page.getByRole('link', { name: 'Open showing calendar' }).first().click();
  await page.locator('select[name="slot"]').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Confirm 30-minute showing' }).click();
  await page.waitForURL(/\/appointments\/[^/]+$/);

  await page.goto('/listings');
  await page
    .locator('section')
    .filter({ hasText: 'Maple Court' })
    .getByRole('link', { name: 'View details' })
    .click();
  await page.getByRole('link', { name: 'Apply' }).first().click();
  await page.waitForURL(/\/apply\/.+/);
  await page.getByLabel('First name').fill('Portal');
  await page.getByLabel('Last name').fill('Target');
  await page.getByLabel('Phone').fill('+1 212 555 0123');
  await page.getByLabel('Current address').fill('100 Previous Street');
  await page.getByLabel('Employer').fill('Acme Corp');
  await page.getByLabel('Monthly income').fill('6500.00');
  const pdf = {
    name: 'document.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 CasaSettle test document'),
  };
  await page.getByLabel('Pay stub').setInputFiles(pdf);
  await page.getByLabel('Government ID').setInputFiles(pdf);
  await page.getByLabel('Credit report').setInputFiles(pdf);
  await page.getByRole('button', { name: 'Submit application' }).click();
  await page.waitForURL(/\/my-applications/);
  await expect(page.getByText('Maple Court').first()).toBeVisible();
  await signOut(page);

  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');
  const row = page.getByRole('row', { name: new RegExp(email.replace('.', '\\.')) });
  await row.getByRole('button', { name: email }).click();
  await page.waitForURL('**/portal');
  await expect(page.getByRole('heading', { name: 'Hello, Portal Target' })).toBeVisible();
  await expect(page.getByRole('link', { name: /CasaSettle Portal Target/ })).toBeVisible();

  const applicationsCard = page.locator('section').filter({ hasText: 'My applications' });
  await applicationsCard.getByRole('link', { name: 'View all' }).click();
  await page.waitForURL('**/my-applications');
  await expect(page.getByRole('heading', { name: 'My applications' })).toBeVisible();
  await expect(page.getByText('Maple Court').first()).toBeVisible();

  await page.goto('/appointments');
  await expect(page.getByRole('heading', { name: 'My appointments' })).toBeVisible();
  await expect(page.getByText('Maple Court').first()).toBeVisible();

  await page.getByRole('link', { name: 'Edit your account' }).click();
  await page.waitForURL('**/account');
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue('Portal Target');
  await page.getByLabel('Phone').fill('+1 212 555 0777');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Your account was updated.')).toBeVisible();
  await expect(page.getByLabel('Phone')).toHaveValue('+1 212 555 0777');
});

test('an owner cannot open the admin console', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/admin');
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('a narrow viewport supports keyboard sign-in without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sign-in');

  await page.getByLabel('Email').fill('tenant@rental.test');
  await page.keyboard.press('Tab');
  await expect(page.locator('input[name="password"]')).toBeFocused();
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await page.waitForURL('**/portal');
  await expect(page.getByRole('heading', { name: 'Hello, Alice Chen' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('an owner invitation can be accepted and opens the tenant portal', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.goto('/tenants');
  await page.getByLabel('Tenant email').fill('newtenant@e2e.test');
  await page.getByRole('button', { name: 'Create invitation link' }).click();

  await expect(page.getByText(/Share this invitation link:/)).toBeVisible();
  const invitePath = (await page.locator('code').first().innerText()).trim();
  expect(invitePath).toMatch(/^\/accept-invitation\//);

  await signOut(page);

  await page.goto(invitePath);
  await expect(page.getByRole('heading', { name: /Join Olivia Owner.s portfolio/ })).toBeVisible();
  await page.getByLabel('Your name').fill('New Tenant');
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Accept invitation' }).click();

  await page.waitForURL('**/portal');
  await expect(page.getByRole('heading', { name: 'Hello, New Tenant' })).toBeVisible();
});

async function createAccount(page: Page, name: string, email: string): Promise<void> {
  await page.goto('/sign-up');
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/check-email/);
  await page.getByRole('link', { name: 'Open the verification link' }).click();
  await page.waitForURL('**/portal');
}

test('a new verified account is a standard user who can browse rentals', async ({ page }) => {
  await createAccount(page, 'Default Tenant', 'default.tenant@e2e.test');

  await expect(page.getByRole('heading', { name: 'Hello, Default Tenant' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Available rentals' })).toBeVisible();

  await signOut(page);
  await signIn(page, 'default.tenant@e2e.test');
  await page.waitForURL('**/portal');
  await expect(page.getByRole('heading', { name: 'Hello, Default Tenant' })).toBeVisible();
});

test('the password field can be shown and hidden', async ({ page }) => {
  await page.goto('/sign-in');
  const password = page.locator('input[name="password"]');
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(password).toHaveAttribute('type', 'password');
});

test('a user changes email only after verifying the new address', async ({ page }) => {
  await createAccount(page, 'Email Changer', 'email.changer@e2e.test');
  await page.goto('/account');

  await page.locator('input[name="newEmail"]').fill('email.changed@e2e.test');
  await page.getByRole('button', { name: 'Send verification' }).click();
  await expect(page.getByText(/Verification link sent to the new address/)).toBeVisible();

  await page.getByRole('link', { name: 'open the email-change link' }).click();
  await expect(page.getByRole('heading', { name: 'Email updated' })).toBeVisible();

  await signIn(page, 'email.changed@e2e.test');
  await page.waitForURL('**/portal');
});

test('an unverified user can resend verification for their current email from the account page', async ({
  page,
}) => {
  await page.goto('/sign-up');
  await page.getByLabel('Your name').fill('Current Email User');
  await page.getByLabel('Email').fill('current.email@e2e.test');
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/check-email/);

  await signIn(page, 'current.email@e2e.test');
  await page.waitForURL('**/appointments');
  await page.goto('/account');

  const card = page.locator('section').filter({ hasText: 'Current email:' });
  await expect(card.getByText('current.email@e2e.test')).toBeVisible();
  await expect(card.getByText('Unverified', { exact: true })).toBeVisible();

  await card
    .getByRole('form', { name: 'Verify current email' })
    .getByRole('button', { name: 'Send verification' })
    .click();
  await expect(page.getByText('Verification link sent to your current email.')).toBeVisible();
  await page.getByRole('link', { name: 'open the verification link' }).click();
  await page.waitForURL('**/portal');

  await page.goto('/account');
  await expect(page.getByText('Verified', { exact: true })).toBeVisible();
});

test('an administrator can deactivate and reactivate an account', async ({ page }) => {
  await createAccount(page, 'Toggle User', 'toggle.user@e2e.test');
  await signOut(page);

  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');
  page.on('dialog', (dialog) => dialog.accept());

  const row = page.getByRole('row', { name: /toggle.user@e2e.test/ });
  await row.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Account deactivated.')).toBeVisible();
  await expect(row.getByText('(disabled)')).toBeVisible();
  await signOut(page);

  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('toggle.user@e2e.test');
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('The email or password is incorrect.')).toBeVisible();

  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');
  const disabledRow = page.getByRole('row', { name: /toggle.user@e2e.test/ });
  await disabledRow.getByRole('button', { name: 'Reactivate' }).click();
  await expect(page.getByText('Account reactivated.')).toBeVisible();
  await signOut(page);

  await signIn(page, 'toggle.user@e2e.test');
  await page.waitForURL('**/portal');
});

test('an unverified account can sign in but only reach appointments', async ({ page }) => {
  await page.goto('/sign-up');
  await page.getByLabel('Your name').fill('Unverified User');
  await page.getByLabel('Email').fill('unverified@e2e.test');
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/check-email/);
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('unverified@e2e.test');
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/appointments');
  await expect(page.getByText('Your account is not verified yet')).toBeVisible();
  const nav = page.getByRole('navigation');
  await expect(nav.getByRole('link', { name: 'Home' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Browse rentals' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'My appointments' })).toBeVisible();
  await expect(
    nav.locator('[aria-disabled="true"]').filter({ hasText: 'My applications' }),
  ).toBeVisible();

  await page.goto('/portal');
  await expect(page).toHaveURL(/\/appointments$/);
});

test('the administrator can change an account to an owner', async ({ page }) => {
  await createAccount(page, 'Role Owner', 'role.owner@e2e.test');
  await signOut(page);

  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');
  const row = page.getByRole('row', { name: /role.owner@e2e.test/ });
  await row.getByRole('checkbox', { name: 'Owner' }).check();
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Account roles updated.')).toBeVisible();
  await signOut(page);

  await signIn(page, 'role.owner@e2e.test');
  await page.waitForURL(/\/properties$/);
  await expect(page.getByText('Your owner workspace is locked')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tenants' })).toHaveCount(0);
});

test('the administrator can change an account to a vendor', async ({ page }) => {
  await createAccount(page, 'Role Vendor', 'role.vendor@e2e.test');
  await signOut(page);

  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');
  const row = page.getByRole('row', { name: /role.vendor@e2e.test/ });
  await row.getByRole('checkbox', { name: 'Vendor' }).check();
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Account roles updated.')).toBeVisible();
  await signOut(page);

  await signIn(page, 'role.vendor@e2e.test');
  await page.waitForURL('**/vendor');
  await expect(page.getByRole('heading', { name: 'Assigned work orders' })).toBeVisible();
});

test('the superadmin account is protected from role changes', async ({ page }) => {
  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');

  const row = page.getByRole('row', { name: /admin@rental.test/ });
  await expect(row.getByText('Protected')).toBeVisible();
  await expect(row.getByRole('checkbox')).toHaveCount(0);
});

test('the administrator invites a user by email and can delete the pending invitation', async ({
  page,
}) => {
  await signIn(page, 'admin@rental.test');
  await page.waitForURL('**/admin');

  await page.getByLabel('User email').fill('invited.user@e2e.test');
  await page.getByLabel('Role').selectOption('ADMIN');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText('Invitation email sent to invited.user@e2e.test.')).toBeVisible();

  const item = page.getByRole('listitem').filter({ hasText: 'invited.user@e2e.test' });
  await item.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Invitation deleted.')).toBeVisible();
});

test('a signed-in user edits their account from the avatar', async ({ page }) => {
  await signIn(page, 'owner@rental.test');
  await page.waitForURL('**/dashboard');

  await page.getByRole('link', { name: 'Edit your account' }).click();
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
  await expect(page.getByRole('link', { name: /CasaSettle/ })).toBeVisible();

  await page.getByLabel('Phone').fill('+1 212 555 0110');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Your account was updated.')).toBeVisible();
  await expect(page.getByLabel('Phone')).toHaveValue('+1 212 555 0110');
});

test('a user requests a password reset and signs in with the new password', async ({ page }) => {
  const email = 'reset.user@e2e.test';

  await page.goto('/sign-up');
  await page.getByLabel('Your name').fill('Reset User');
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"]').fill('password123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/check-email/);

  await page.goto('/forgot-password');
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('If an account exists for that email')).toBeVisible();

  await page.getByRole('link', { name: 'Open the reset link (development)' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  await page.locator('input[name="password"]').fill('resetpassword123');
  await page.locator('input[name="confirmPassword"]').fill('resetpassword123');
  await page.getByRole('button', { name: 'Save new password' }).click();

  await page.waitForURL('**/sign-in');
  await expect(page.getByText('Password reset. Sign in with your new password.')).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"]').fill('resetpassword123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/appointments');
});
