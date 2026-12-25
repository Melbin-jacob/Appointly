import type { Database } from '@appointly/db';
import { en } from '@appointly/shared/copy';
import { type Browser, expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';
import { emailText } from './mailpit';

/** Shared by the public booking specs. */
export function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

/**
 * A fresh shop (its own free times, so parallel projects never race for them): open every day 9–5, Devon K.
 * and Aisha M. working 9–5, "Fade" by either of them, "Beard trim" by Devon only.
 */
export async function shopWithTeam(page: Page, name: string) {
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
export async function visitor(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `192.0.2.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  return ctx.newPage();
}

/** Days ahead in the day strip (not today: its times may be over by the time the test runs). */
export async function pickDay(page: Page, ahead: number) {
  await page.getByRole('list', { name: en.book.day }).getByRole('button').nth(ahead).click();
}
export const firstTime = (page: Page) => page.getByRole('button', { name: /^\d{1,2}:\d{2}/ }).first();

/** Details → code from the email; leaves the visitor on the code step with the code filled in. */
export async function detailsAndCode(page: Page, name: string, email: string) {
  await expect(page.getByRole('heading', { name: en.book.details })).toBeFocused();
  await page.getByLabel(en.book.name, { exact: true }).fill(name);
  await page.getByLabel(en.book.email, { exact: true }).fill(email);
  await page.getByRole('button', { name: en.book.sendCode }).click();
  await expect(page.getByRole('heading', { name: en.book.codeTitle })).toBeVisible();
  const code = /\b(\d{6})\b/.exec(await emailText(email, 'booking code'))?.[1] ?? '';
  await page.getByLabel(en.book.code).fill(code);
}
