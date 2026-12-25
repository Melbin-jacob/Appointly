import { en, format } from '@appointly/shared/copy';
import { expect, type Page, test } from '@playwright/test';

import { expectAccessible } from './a11y';
import { admin, detailsAndCode, firstTime, pickDay, shopWithTeam, visitor } from './book-helpers';
import { uniqueEmail } from './mailpit';

/**
 * Phase 3 accessibility pass: every web screen (and every dialog) has no WCAG 2.2 A/AA violations that axe
 * can detect, in the light and the dark theme, at desktop width and at 400 px (the two projects).
 */
test.describe.configure({ timeout: 180_000 });

async function settled(page: Page, url: string, heading?: string | RegExp) {
  await page.goto(url);
  if (heading) await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test('public and sign-in pages', async ({ page }) => {
  for (const [url, name] of [
    ['/', 'landing'],
    ['/pricing', 'pricing'],
    ['/legal/terms', 'terms'],
    ['/legal/privacy', 'privacy'],
    ['/legal/cancellation', 'cancellation'],
    ['/login', 'login'],
    ['/signup', 'signup'],
    ['/forgot-password', 'forgot password'],
    ['/join/not-a-real-token', 'join (bad link)'],
    ['/book/no-such-shop', 'booking 404'],
  ] as const) {
    await settled(page, url);
    await expectAccessible(page, name);
  }
});

test('owner screens and dialogs', async ({ page }) => {
  const shop = await shopWithTeam(page, 'Access Cuts');
  for (const step of ['hours', 'services', 'team', 'share'] as const) {
    await settled(page, `/admin/setup/${step}`);
    await expectAccessible(page, `setup ${step}`);
  }

  const db = admin();
  const { data: customers } = await db
    .from('customers')
    .insert([
      { business_id: shop.businessId, name: 'Riley Risk', email: 'riley@example.com' },
      { business_id: shop.businessId, name: 'Dana Direct' },
    ])
    .select('id, name');
  const riley = customers?.find((c) => c.name === 'Riley Risk')?.id ?? '';
  const dana = customers?.find((c) => c.name === 'Dana Direct')?.id ?? '';
  await db
    .from('client_reliability')
    .upsert({ business_id: shop.businessId, customer_id: riley, no_shows: 2, total: 3 });
  const { data: svc } = await db
    .from('services')
    .select('id')
    .eq('business_id', shop.businessId)
    .limit(1)
    .single();
  const today = new Date();
  const at = (days: number, hour: number) =>
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days, hour));
  const appt = (customer: string, status: 'pending' | 'accepted', start: Date) => ({
    business_id: shop.businessId,
    customer_id: customer,
    staff_id: shop.devon,
    service_id: svc?.id ?? '',
    status,
    starts_at: start.toISOString(),
    ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
    hold_expires_at: status === 'pending' ? new Date(Date.now() + 20 * 3_600_000).toISOString() : null,
  });
  const ins = await db
    .from('appointments')
    .insert([appt(riley, 'pending', at(2, 10)), appt(dana, 'accepted', at(3, 11))]);
  expect(ins.error).toBeNull();
  await db.from('waitlist').insert({
    business_id: shop.businessId,
    customer_id: dana,
    date_from: at(4, 0).toISOString().slice(0, 10),
    date_to: at(4, 0).toISOString().slice(0, 10),
  });

  await settled(page, '/admin', /./);
  await expectAccessible(page, 'dashboard');

  await settled(page, '/admin/appointments', en.appointments.title);
  for (const tab of ['confirmed', 'done', 'pending'] as const) {
    await page.getByRole('tab', { name: new RegExp(`^${en.appointments.tabs[tab]}`) }).click();
    await page.waitForLoadState('networkidle');
    await expectAccessible(page, `appointments ${tab}`);
  }
  await page
    .getByRole('button', { name: format(en.appointments.openDetails, { client: 'Riley Risk' }) })
    .click();
  await expect(page.getByRole('dialog', { name: 'Riley Risk' })).toBeVisible();
  await expectAccessible(page, 'appointment drawer', 'dialog[open]');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: en.bookingForm.open }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectAccessible(page, 'booking modal', 'dialog[open]');
  await page.keyboard.press('Escape');

  await settled(page, '/admin/calendar', en.calendar.title);
  await expectAccessible(page, 'calendar');

  await settled(page, '/admin/clients', en.clients.title);
  await expectAccessible(page, 'clients');
  await settled(page, `/admin/clients/${riley}`, 'Riley Risk');
  await expectAccessible(page, 'client detail');

  await settled(page, '/admin/staff', en.staff.title);
  await expectAccessible(page, 'staff');
  await page.getByRole('button', { name: en.staff.add }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectAccessible(page, 'staff form', 'dialog[open]');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: en.staff.invite }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectAccessible(page, 'invite', 'dialog[open]');
  await page.keyboard.press('Escape');

  await settled(page, '/admin/staff/preview');
  await expectAccessible(page, 'portal preview');

  await settled(page, '/admin/services', en.services.title);
  await expectAccessible(page, 'services');
  await page.getByRole('button', { name: en.services.add }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectAccessible(page, 'service form', 'dialog[open]');
  await page.keyboard.press('Escape');

  await settled(page, '/admin/settings', en.settings.title);
  await expectAccessible(page, 'settings');
  await settled(page, '/admin/waitlist', en.waitlist.title);
  await expectAccessible(page, 'waitlist');
});

test('booking flow, manage page and staff portal', async ({ page, browser }) => {
  const shop = await shopWithTeam(page, 'Access Book');
  const v = await visitor(browser);
  await settled(v, `/book/${shop.slug}`);
  await expectAccessible(v, 'book: service');
  await v.getByRole('button', { name: /Fade/ }).click();
  await expect(v.getByRole('heading', { name: en.book.chooseStaff })).toBeFocused();
  await expectAccessible(v, 'book: team member');
  await v.getByRole('button', { name: /Devon K\./ }).click();
  await pickDay(v, 2);
  await expect(firstTime(v)).toBeVisible();
  await expectAccessible(v, 'book: time');
  await firstTime(v).click();
  await expect(v.getByRole('heading', { name: en.book.details })).toBeFocused();
  await expectAccessible(v, 'book: details');
  await detailsAndCode(v, 'Ana Access', uniqueEmail('a11y'));
  await expectAccessible(v, 'book: code');
  await v.getByRole('button', { name: en.book.submit }).click();
  await expect(v.getByRole('heading', { name: en.book.doneTitle })).toBeVisible();
  await expectAccessible(v, 'book: done');
  await v.getByRole('link', { name: en.book.manageLink }).click();
  await expect(v.getByRole('heading', { level: 1 })).toBeVisible();
  await v.waitForLoadState('networkidle');
  await expectAccessible(v, 'manage');
  await v.context().close();

  // Devon signs in to the portal; each tab is scanned.
  const db = admin();
  const email = uniqueEmail('a11y-staff');
  const user = await db.auth.admin.createUser({ email, password: 'correct-horse-42', email_confirm: true });
  await db
    .from('staff')
    .update({ user_id: user.data.user?.id ?? '' })
    .eq('id', shop.devon);
  const s = await visitor(browser);
  await s.goto('/login');
  await s.getByLabel(en.auth.email).fill(email);
  await s.getByLabel(en.auth.password).fill('correct-horse-42');
  await s.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(s).toHaveURL(/\/staff$/);
  for (const tab of ['requests', 'appointments', 'hours', 'services', 'profile'] as const) {
    await s.getByRole('tab', { name: en.portal.tabs[tab] }).click();
    // The portal polls (no network-idle): wait for the tab's panel and any loading text to go.
    await expect(s.getByRole('tabpanel')).toBeVisible();
    await expect(s.getByText(en.common.loading)).toHaveCount(0);
    await expectAccessible(s, `portal ${tab}`);
  }
  await s.context().close();
});
