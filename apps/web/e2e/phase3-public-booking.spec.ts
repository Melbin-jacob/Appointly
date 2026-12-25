import type { Database } from '@appointly/db';
import { en } from '@appointly/shared/copy';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';
import { emailText, uniqueEmail } from './mailpit';

/** Phase 3: the public booking page `/book/[slug]` and the manage-by-link page. */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

/**
 * A fresh shop (its own free times, so parallel projects never race for them): open every day 9–5, Devon K.
 * and Aisha M. working 9–5, "Fade" by either of them, "Beard trim" by Devon only.
 */
async function shopWithTeam(page: Page, name: string) {
  const { slug } = await newOwnerWithBusiness(page, name);
  const db = admin();
  const { data: biz } = await db.from('businesses').select('id').eq('slug', slug).single();
  const businessId = biz?.id ?? '';
  const days = Array.from({ length: 7 }, (_, weekday) => weekday);
  await db.from('business_hours').upsert(
    days.map((weekday) => ({
      business_id: businessId,
      weekday,
      is_open: true,
      open_min: 540,
      close_min: 1020,
    })),
  );
  const { data: staff } = await db
    .from('staff')
    .insert([
      { business_id: businessId, display_name: 'Devon K.', role_title: 'Senior Barber' },
      { business_id: businessId, display_name: 'Aisha M.' },
    ])
    .select('id, display_name');
  const devon = staff?.find((s) => s.display_name === 'Devon K.')?.id ?? '';
  const aisha = staff?.find((s) => s.display_name === 'Aisha M.')?.id ?? '';
  await db.from('staff_hours').upsert(
    [devon, aisha].flatMap((staffId) =>
      days.map((weekday) => ({
        business_id: businessId,
        staff_id: staffId,
        weekday,
        is_working: true,
        start_min: 540,
        end_min: 1020,
      })),
    ),
  );
  const { data: services } = await db
    .from('services')
    .insert([
      {
        business_id: businessId,
        name: 'Fade',
        duration_mins: 30,
        price: 45,
        staff_mode: 'selected',
        display_order: 1,
      },
      {
        business_id: businessId,
        name: 'Beard trim',
        duration_mins: 15,
        staff_mode: 'selected',
        display_order: 2,
      },
    ])
    .select('id, name');
  const fade = services?.find((s) => s.name === 'Fade')?.id ?? '';
  const beard = services?.find((s) => s.name === 'Beard trim')?.id ?? '';
  await db.from('staff_services').insert([
    { business_id: businessId, staff_id: devon, service_id: fade },
    { business_id: businessId, staff_id: aisha, service_id: fade },
    { business_id: businessId, staff_id: devon, service_id: beard },
  ]);
  return { slug, businessId, devon, aisha };
}

/** A visitor's own browser, from their own address (per-IP rate limits). */
async function visitor(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `192.0.2.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  return ctx.newPage();
}

/** Days ahead in the day strip (not today: its times may be over by the time the test runs). */
async function pickDay(page: Page, ahead: number) {
  await page.getByRole('list', { name: en.book.day }).getByRole('button').nth(ahead).click();
}
const firstTime = (page: Page) => page.getByRole('button', { name: /^\d{1,2}:\d{2}/ }).first();

/** Details → code from the email; leaves the visitor on the code step with the code filled in. */
async function detailsAndCode(page: Page, name: string, email: string) {
  await expect(page.getByRole('heading', { name: en.book.details })).toBeFocused();
  await page.getByLabel(en.book.name, { exact: true }).fill(name);
  await page.getByLabel(en.book.email, { exact: true }).fill(email);
  await page.getByRole('button', { name: en.book.sendCode }).click();
  await expect(page.getByRole('heading', { name: en.book.codeTitle })).toBeVisible();
  const code = /\b(\d{6})\b/.exec(await emailText(email, 'booking code'))?.[1] ?? '';
  await page.getByLabel(en.book.code).fill(code);
}

test('a visitor books with a chosen team member, then cancels from the manage link', async ({
  page,
  browser,
}) => {
  const shop = await shopWithTeam(page, 'Book Cuts');
  const v = await visitor(browser);
  await v.goto(`/book/${shop.slug}`);
  await expect(v.getByRole('heading', { level: 1, name: 'Book Cuts' })).toBeVisible();

  // Service (price and length shown) → who → day → time.
  await expect(v.getByRole('button', { name: /Fade.*30 min.*\$45\.00/ })).toBeVisible();
  await v.getByRole('button', { name: /Fade/ }).click();
  await expect(v.getByRole('heading', { name: en.book.chooseStaff })).toBeFocused();
  await expect(v.getByRole('button', { name: new RegExp(en.book.anyone) })).toBeVisible();
  await v.getByRole('button', { name: /Aisha M\./ }).click();
  await expect(v.getByRole('heading', { name: en.book.chooseTime })).toBeVisible();
  await pickDay(v, 2);
  await firstTime(v).click();

  // The summary shows each choice with a Change button.
  const steps = v.getByRole('list', { name: en.book.stepsLabel });
  await expect(steps).toContainText('Fade');
  await expect(steps).toContainText('Aisha M.');

  const email = uniqueEmail('visitor');
  await detailsAndCode(v, 'Ana Client', email);
  await v.getByRole('button', { name: en.book.submit }).click();
  await expect(v.getByRole('heading', { name: en.book.doneTitle })).toBeVisible();
  await expect(v.getByText(/Book Cuts will confirm your Fade with Aisha M\./)).toBeVisible();

  const { data: appt } = await admin()
    .from('appointments')
    .select('id, status, staff_id')
    .eq('business_id', shop.businessId)
    .single();
  expect(appt).toMatchObject({ status: 'pending', staff_id: shop.aisha });

  // Manage link: view, then cancel with two taps.
  await v.getByRole('link', { name: en.book.manageLink }).click();
  await expect(v).toHaveURL(new RegExp(`/book/${shop.slug}/manage/${appt?.id ?? ''}#`));
  await expect(v.getByText(en.book.manage.status.pending)).toBeVisible();
  await v.getByLabel(en.book.manage.reason).fill('Plans changed');
  const cancel = v.getByRole('button', { name: new RegExp(en.book.manage.cancel) });
  await cancel.click();
  await v.getByRole('button', { name: en.common.tapAgain }).click();
  await expect(v.getByText(en.book.manage.cancelled)).toBeVisible();
  await expect(v.getByText(en.book.manage.status.cancelled, { exact: true })).toBeVisible();
  const { data: after } = await admin()
    .from('appointments')
    .select('status')
    .eq('id', appt?.id ?? '')
    .single();
  expect(after?.status).toBe('cancelled');
  await v.context().close();
});

test('first come, first served: a time taken meanwhile sends the visitor back to pick again', async ({
  page,
  browser,
}) => {
  const shop = await shopWithTeam(page, 'Race Cuts');
  const [late, early] = [await visitor(browser), await visitor(browser)];

  // Beard trim: only Devon offers it, so the "who" step is skipped. Both visitors pick the same first time.
  for (const v of [late, early]) {
    await v.goto(`/book/${shop.slug}`);
    await v.getByRole('button', { name: /Beard trim/ }).click();
    await expect(v.getByRole('heading', { name: en.book.chooseTime })).toBeFocused();
    await expect(v.getByRole('list', { name: en.book.stepsLabel })).not.toContainText(en.book.staff);
    await pickDay(v, 1);
  }
  const taken = (await firstTime(late).textContent()) ?? '';
  await firstTime(late).click();
  await detailsAndCode(late, 'Late Visitor', uniqueEmail('late'));

  await firstTime(early).click();
  await detailsAndCode(early, 'Early Visitor', uniqueEmail('early'));
  await early.getByRole('button', { name: en.book.submit }).click();
  await expect(early.getByRole('heading', { name: en.book.doneTitle })).toBeVisible();

  await late.getByRole('button', { name: en.book.submit }).click();
  await expect(late.getByText(en.errors.SLOT_TAKEN)).toBeVisible();
  await expect(late.getByRole('heading', { name: en.book.chooseTime })).toBeVisible();
  await expect(firstTime(late)).not.toHaveText(taken);

  // A new time books straight away: the email was verified a moment ago.
  await firstTime(late).click();
  await late.getByRole('button', { name: en.book.sendCode }).click();
  await expect(late.getByRole('heading', { name: en.book.doneTitle })).toBeVisible();
  const { count } = await admin()
    .from('appointments')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', shop.businessId)
    .eq('status', 'pending');
  expect(count).toBe(2);
  await late.context().close();
  await early.context().close();
});

test('unknown shops and broken manage links say so', async ({ page }) => {
  const res = await page.goto('/book/no-such-shop-here');
  expect(res?.status()).toBe(404);
  await page.goto(`/book/mikes-luxury/manage/0e4c5d6a-1111-4000-8000-000000000001#short`);
  await expect(page.getByText(en.book.manage.notFound)).toBeVisible();
  await expect(page.getByRole('link', { name: en.book.manage.bookAgain })).toHaveAttribute(
    'href',
    '/book/mikes-luxury',
  );
});
