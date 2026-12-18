import { en } from '@appointly/shared/copy';
import { expect, type Page } from '@playwright/test';

import { linkFromEmail, uniqueEmail } from './mailpit';

/** Sign up, confirm by email and register a business; ends on the setup wizard. */
export async function newOwnerWithBusiness(page: Page, businessName: string) {
  // Each owner signs up from their own address (TEST-NET-3), as real owners do: parallel specs would
  // otherwise share one per-IP `auth` rate-limit bucket (10/min) and trip it.
  await page.setExtraHTTPHeaders({
    'x-forwarded-for': `203.0.113.${String(1 + Math.floor(Math.random() * 254))}`,
  });
  const email = uniqueEmail('owner');
  const slug = `e2e-${Math.random().toString(36).slice(2, 10)}`;
  await page.goto('/signup');
  await page.getByLabel(en.auth.email).fill(email);
  await page.getByLabel(en.auth.password).fill('correct-horse-42');
  await page.getByRole('button', { name: en.auth.signUpCta }).click();
  await expect(page.getByRole('heading', { name: en.auth.checkEmailTitle })).toBeVisible();
  await page.goto(await linkFromEmail(email, '/auth/confirm'));
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel(en.onboarding.businessName).fill(businessName);
  await page.getByLabel(en.onboarding.username).fill(slug);
  await page.getByLabel(en.onboarding.address).fill('1 Test St, Toronto');
  await page.getByRole('button', { name: en.onboarding.cta }).click();
  await expect(page).toHaveURL(/\/admin\/setup\/hours/);
  return { email, slug };
}
