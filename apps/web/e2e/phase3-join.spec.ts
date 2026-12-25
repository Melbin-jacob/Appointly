import type { Database } from '@appointly/db';
import { en, format, plural } from '@appointly/shared/copy';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';
import { linkFromEmail, uniqueEmail } from './mailpit';

/** Phase 3: `/join/[token]` — check the invite, sign up or sign in, profile + hours, accept. */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

/** Owner invites `name` from the Staff page; returns the personal link shown in the modal. */
async function inviteFromStaffPage(page: Page, name: string, email: string): Promise<string> {
  await page.goto('/admin/staff');
  await page.getByRole('button', { name: en.staff.invite }).click();
  const modal = page.getByRole('dialog', { name: en.staff.inviteModal.title });
  await modal.getByLabel(en.staff.inviteModal.name).fill(name);
  await modal.getByLabel(en.staff.inviteModal.email).fill(email);
  await modal.getByLabel(en.staff.inviteModal.role).fill('Apprentice');
  await modal.getByRole('button', { name: en.staff.inviteModal.cta }).click();
  const link = (await modal.locator('code').textContent()) ?? '';
  expect(link).toContain('/join/');
  await modal.getByRole('button', { name: en.staff.inviteModal.done }).click();
  return new URL(link).pathname;
}

/** A separate browser for the joiner, from their own address (per-IP auth rate limit). */
async function joinerPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `198.51.100.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  return ctx.newPage();
}

test('a new person joins from the invite link: sign up, confirm, profile + hours, portal', async ({
  page,
  browser,
}) => {
  await newOwnerWithBusiness(page, 'Join Cuts');
  const email = uniqueEmail('joiner');
  const joinPath = await inviteFromStaffPage(page, 'Sam Newhire', email);

  const joiner = await joinerPage(browser);
  await joiner.goto(joinPath);
  await expect(
    joiner.getByRole('heading', { level: 1, name: format(en.join.title, { business: 'Join Cuts' }) }),
  ).toBeVisible();
  await expect(joiner.getByText(en.join.signInRequired)).toBeVisible();

  // Create an account: email prefilled; the confirmation link comes back to the join screen.
  await joiner.getByRole('link', { name: en.join.createAccount }).click();
  await expect(joiner.getByLabel(en.auth.email)).toHaveValue(email);
  await joiner.getByLabel(en.auth.password).fill('correct-horse-42');
  await joiner.getByRole('button', { name: en.auth.signUpCta }).click();
  await expect(joiner.getByRole('heading', { name: en.auth.checkEmailTitle })).toBeVisible();
  await joiner.goto(await linkFromEmail(email, '/auth/confirm'));
  await expect(joiner).toHaveURL(new RegExp(`${joinPath}$`));

  // Profile prefilled from the invite; email is the account's.
  await expect(joiner.getByRole('heading', { name: en.join.profileTitle })).toBeVisible();
  await expect(joiner.getByLabel(en.join.name)).toHaveValue('Sam Newhire');
  await expect(joiner.getByLabel(en.join.role)).toHaveValue('Apprentice');
  await expect(joiner.getByLabel(en.join.email)).toHaveValue(email);
  await joiner.getByLabel(en.join.role).fill('Junior Barber');

  // Weekly hours: Mon–Fri 9–5 to start; add Saturday 10:00–14:00, drop Friday.
  await expect(joiner.getByText(en.join.hoursIntro)).toBeVisible();
  const sat = en.weekdayNames[5];
  const fri = en.weekdayNames[4];
  await joiner.getByLabel(format(en.portal.hours.workOn, { day: sat })).check();
  await joiner.getByLabel(`${sat} ${en.portal.hours.starts}`).fill('10:00');
  await joiner.getByLabel(`${sat} ${en.portal.hours.ends}`).fill('14:00');
  await joiner.getByLabel(format(en.portal.hours.workOn, { day: fri })).uncheck();
  await joiner.getByRole('button', { name: en.join.cta }).click();

  await expect(joiner).toHaveURL(/\/staff\?welcome=1$/);
  await expect(joiner.getByRole('status')).toHaveText(en.join.welcome);
  await expect(
    joiner.getByRole('heading', { level: 1, name: format(en.portal.greeting, { name: 'Sam Newhire' }) }),
  ).toBeVisible();

  // Saved as entered.
  const db = admin();
  const { data: staff } = await db
    .from('staff')
    .select('id, role_title, email, staff_hours(weekday, is_working, start_min, end_min)')
    .eq('email', email)
    .single();
  expect(staff?.role_title).toBe('Junior Barber');
  const byDay = new Map(staff?.staff_hours.map((h) => [h.weekday, h]));
  expect(byDay.get(5)).toMatchObject({ is_working: true, start_min: 600, end_min: 840 });
  expect(byDay.get(4)?.is_working).toBe(false);
  expect(byDay.get(0)).toMatchObject({ is_working: true, start_min: 540, end_min: 1020 });

  // The link is spent; the owner sees a new active member and no pending invite.
  await joiner.goto(joinPath);
  await expect(joiner.getByRole('heading', { name: en.errors.INVITE_NOT_FOUND })).toBeVisible();
  await page.goto('/admin/staff');
  await expect(
    page.getByText(
      `${plural('en', en.staff.summaryActive, 1)} · ${plural('en', en.staff.summaryInvited, 0)}`,
    ),
  ).toBeVisible();
  await joiner.context().close();
});

test('someone with an account signs in from the invite and joins', async ({ page, browser }) => {
  await newOwnerWithBusiness(page, 'Sign In Cuts');
  const email = uniqueEmail('member');
  await admin().auth.admin.createUser({ email, password: 'correct-horse-42', email_confirm: true });
  const joinPath = await inviteFromStaffPage(page, 'Riley Existing', email);

  const joiner = await joinerPage(browser);
  await joiner.goto(joinPath);
  await joiner.getByRole('link', { name: en.join.signIn }).click();
  await joiner.getByLabel(en.auth.email).fill(email);
  await joiner.getByLabel(en.auth.password).fill('correct-horse-42');
  await joiner.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(joiner).toHaveURL(new RegExp(`${joinPath}$`));
  await joiner.getByRole('button', { name: en.join.cta }).click();
  await expect(joiner.getByRole('status')).toHaveText(en.join.welcome);
  await joiner.context().close();
});

test('an unknown invite link says so', async ({ page }) => {
  await page.goto(`/join/${'x'.repeat(43)}`);
  await expect(page.getByRole('heading', { name: en.errors.INVITE_NOT_FOUND })).toBeVisible();
  await expect(page.getByText(en.join.notFoundHint)).toBeVisible();
});
