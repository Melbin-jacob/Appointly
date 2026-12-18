import { en } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { linkFromEmail, uniqueEmail } from './mailpit';

/** Phase 1 gate: a new owner signs up, confirms by email, creates a business and lands on the dashboard. */
test('owner signs up, confirms email, creates a business and reaches the dashboard', async ({ page }) => {
  const email = uniqueEmail('owner');
  const slug = `e2e-${Math.random().toString(36).slice(2, 10)}`;

  await page.goto('/signup');
  await page.getByLabel(en.auth.email).fill(email);
  await page.getByLabel(en.auth.password).fill('correct-horse-42');
  await page.getByRole('button', { name: en.auth.signUpCta }).click();
  await expect(page.getByRole('heading', { name: en.auth.checkEmailTitle })).toBeVisible();

  // Protected pages stay closed until the email is confirmed and the user is signed in.
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login/);

  const confirm = await linkFromEmail(email, '/auth/confirm');
  expect(confirm).toContain('token_hash=');
  await page.goto(confirm);
  await expect(page).toHaveURL(/\/onboarding/);

  await page.getByLabel(en.onboarding.businessName).fill('E2E Barbers');
  await page.getByLabel(en.onboarding.username).fill(slug);
  await page.getByLabel(en.onboarding.address).fill('1 Test St, Toronto');
  await page.getByRole('button', { name: en.onboarding.cta }).click();

  // New businesses land on the setup wizard; it can be left for later.
  await expect(page).toHaveURL(/\/admin\/setup\/hours/);
  await page.getByRole('link', { name: en.setup.skipAll }).click();
  await expect(page.getByRole('heading', { name: en.dashboard.title, exact: true })).toBeVisible();
  await expect(page.getByText('E2E Barbers')).toBeVisible();
  await expect(page.getByText(/Free trial ends/)).toBeVisible();
  await expect(page.getByRole('heading', { name: en.setup.dashboardCard.title })).toBeVisible();

  // Signing out ends the session.
  await page.getByRole('button', { name: en.auth.signOut }).click();
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login/);
});

test('a taken booking link name is reported in the form', async ({ page }) => {
  const email = uniqueEmail('dup');
  await page.goto('/signup');
  await page.getByLabel(en.auth.email).fill(email);
  await page.getByLabel(en.auth.password).fill('correct-horse-42');
  await page.getByRole('button', { name: en.auth.signUpCta }).click();
  await page.goto(await linkFromEmail(email, '/auth/confirm'));
  await expect(page).toHaveURL(/\/onboarding/);

  await page.getByLabel(en.onboarding.businessName).fill('Copycat');
  await page.getByLabel(en.onboarding.username).fill('mikes-luxury'); // seeded demo business
  await page.getByLabel(en.onboarding.address).fill('2 Test St');
  await page.getByRole('button', { name: en.onboarding.cta }).click();
  await expect(page.getByText(en.errors.USERNAME_TAKEN)).toBeVisible();
  await expect(page).toHaveURL(/\/onboarding/);
});

test('the seeded owner can sign in with a password', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel(en.auth.email).fill('mike@example.com');
  await page.getByLabel(en.auth.password).fill('demo-pass-2026');
  await page.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByText("Mike's Luxury")).toBeVisible();
});

test('a user resets a forgotten password from the emailed link', async ({ page }) => {
  const email = uniqueEmail('reset');
  await page.goto('/signup');
  await page.getByLabel(en.auth.email).fill(email);
  await page.getByLabel(en.auth.password).fill('first-password-1');
  await page.getByRole('button', { name: en.auth.signUpCta }).click();
  await page.goto(await linkFromEmail(email, 'type=signup'));
  await page.context().clearCookies();

  await page.goto('/forgot-password');
  await page.getByLabel(en.auth.email).fill(email);
  await page.getByRole('button', { name: en.auth.resetCta }).click();
  await expect(page.getByText(en.auth.resetSent)).toBeVisible();

  await page.goto(await linkFromEmail(email, 'type=recovery'));
  await expect(page).toHaveURL(/\/update-password/);
  await page.getByLabel(en.auth.newPassword).fill('second-password-2');
  await page.getByRole('button', { name: en.auth.updatePasswordCta }).click();
  // Saved → straight into the app (this user has no business yet, so onboarding).
  await expect(page).toHaveURL(/\/onboarding/);

  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel(en.auth.email).fill(email);
  await page.getByLabel(en.auth.password).fill('second-password-2');
  await page.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(page).toHaveURL(/\/(admin|onboarding)/);
});
