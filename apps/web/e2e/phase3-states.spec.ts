import { en } from '@appointly/shared/copy';
import { expect, type Page, test } from '@playwright/test';

import { admin, shopWithTeam } from './book-helpers';
import { uniqueEmail } from './mailpit';

/**
 * Phase 3: every screen copes with a failing API (an error message with Retry, never a blank screen or a
 * spinner that never ends) and recovers on Retry; dialogs keep keyboard focus inside and give it back.
 */
test.describe.configure({ timeout: 180_000 });

const ERROR_COPY = /Something went wrong|try again/i;

/** Makes every API read fail with a 500 until the returned function is called. */
async function failReads(page: Page) {
  const handler = (route: Parameters<Parameters<Page['route']>[1]>[0]) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'INTERNAL', message: 'boom' } }),
        })
      : route.continue();
  await page.route('**/api/v1/**', handler);
  return () => page.unroute('**/api/v1/**', handler);
}

async function expectErrorThenRecover(page: Page, url: string, before?: () => Promise<void>) {
  const restore = await failReads(page);
  await page.goto(url);
  await before?.();
  const alert = page.getByRole('alert').filter({ hasText: ERROR_COPY }).first();
  await expect(alert, `${url}: error shown`).toBeVisible({ timeout: 20_000 });
  const retry = page.getByRole('button', { name: en.common.retry }).first();
  await expect(retry, `${url}: retry offered`).toBeVisible();
  await restore();
  await retry.click();
  await expect(page.getByRole('alert').filter({ hasText: ERROR_COPY }), `${url}: recovers`).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(page.getByText(en.common.loading)).toHaveCount(0);
}

test('owner screens show an error with Retry when the API fails, then recover', async ({ page }) => {
  const shop = await shopWithTeam(page, 'Failing Cuts');
  const { data: c } = await admin()
    .from('customers')
    .insert({ business_id: shop.businessId, name: 'Casey State' })
    .select('id')
    .single();
  for (const url of [
    '/admin',
    '/admin/appointments',
    '/admin/calendar',
    '/admin/clients',
    `/admin/clients/${c?.id ?? ''}`,
    '/admin/staff',
    '/admin/services',
    '/admin/settings',
    '/admin/waitlist',
    '/admin/setup/hours',
    '/admin/setup/services',
    '/admin/setup/team',
  ]) {
    await expectErrorThenRecover(page, url);
  }
});

test('staff portal and public booking show an error with Retry, then recover', async ({ page, browser }) => {
  const shop = await shopWithTeam(page, 'Failing Book');
  // The first step comes with the page; free times are the first API read.
  await expectErrorThenRecover(page, `/book/${shop.slug}`, async () => {
    await page.getByRole('button', { name: /Fade/ }).click();
    await page.getByRole('button', { name: /Devon K\./ }).click();
  });

  const db = admin();
  const email = uniqueEmail('state-staff');
  const user = await db.auth.admin.createUser({ email, password: 'correct-horse-42', email_confirm: true });
  await db
    .from('staff')
    .update({ user_id: user.data.user?.id ?? '' })
    .eq('id', shop.devon);
  const ctx = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `198.51.100.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  const s = await ctx.newPage();
  await s.goto('/login');
  await s.getByLabel(en.auth.email).fill(email);
  await s.getByLabel(en.auth.password).fill('correct-horse-42');
  await s.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(s).toHaveURL(/\/staff$/);
  await expectErrorThenRecover(s, '/staff');
  await ctx.close();
});

test('dialogs keep focus inside, close on Escape and give focus back', async ({ page }) => {
  await shopWithTeam(page, 'Focus Cuts');
  for (const [url, open] of [
    ['/admin/appointments', en.bookingForm.open],
    ['/admin/staff', en.staff.add],
    ['/admin/services', en.services.add],
  ] as const) {
    await page.goto(url);
    const opener = page.getByRole('button', { name: open }).first();
    await opener.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => {
        const a = document.activeElement;
        // Focus may sit on the browser chrome between cycles (body); it must never land on the page behind.
        return !a || a === document.body || Boolean(a.closest('dialog[open]'));
      });
      expect(inside, `${url}: Tab ${String(i + 1)} stays in the dialog`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener, `${url}: focus returns to the opener`).toBeFocused();
  }
});
