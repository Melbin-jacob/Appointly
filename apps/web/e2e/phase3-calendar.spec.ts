import type { Database } from '@appointly/db';
import { addDaysIso, zonedParts, zonedToUtc } from '@appointly/shared';
import { en, format, plural } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';

/**
 * Phase 3: week calendar. Staff-name chips in their colours, two staff in one slot, dashed pending,
 * "↳ Name" continuation, an open Sunday (special day) shown, week navigation and the mini month.
 */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

const mondayOf = (d: string) => addDaysIso(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
const fullDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'full', timeZone: 'UTC' });
const weekDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });
const utc = (d: string) => new Date(`${d}T12:00:00Z`);

test('the week calendar shows staff chips, pending, continuation and an open Sunday', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Cal Cuts');
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const businessId = me.memberships[0]?.businessId ?? '';
  const headers = { 'x-business-id': businessId };
  const biz = (await (await page.request.get('/api/v1/business', { headers })).json()) as {
    business: { timezone: string };
  };
  const tz = biz.business.timezone;
  const svc = await page.request.post('/api/v1/services', {
    headers,
    data: { name: 'Fade', durationMins: 30, staffMode: 'any' },
  });
  const serviceId = ((await svc.json()) as { service: { id: string } }).service.id;
  const newStaff = async (displayName: string, color: string) => {
    const res = await page.request.post('/api/v1/staff', { headers, data: { displayName, color } });
    return ((await res.json()) as { staff: { id: string } }).staff.id;
  };
  const pat = await newStaff('Pat Barber', '#2F6F8F');
  const lee = await newStaff('Lee Stylist', '#8F2F6F');

  const today = zonedParts(new Date(), tz).date;
  const nextMonday = addDaysIso(mondayOf(today), 7);
  const tuesday = addDaysIso(nextMonday, 1);
  const sunday = addDaysIso(nextMonday, 6);
  const db = admin();
  const special = await db
    .from('special_days')
    .insert({ business_id: businessId, day: sunday, is_closed: false, open_min: 600, close_min: 840 });
  expect(special.error).toBeNull();
  const cust = await db
    .from('customers')
    .insert([
      { business_id: businessId, name: 'Dana Long' },
      { business_id: businessId, name: 'Sam Waiting' },
    ])
    .select('id, name');
  const id = (name: string) => cust.data?.find((c) => c.name === name)?.id ?? '';
  const at = (minute: number, length: number) => {
    const start = zonedToUtc(tuesday, minute, tz);
    return {
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + length * 60_000).toISOString(),
    };
  };
  const ins = await db.from('appointments').insert([
    {
      business_id: businessId,
      service_id: serviceId,
      staff_id: pat,
      customer_id: id('Dana Long'),
      status: 'accepted',
      ...at(600, 90),
    },
    {
      business_id: businessId,
      service_id: serviceId,
      staff_id: lee,
      customer_id: id('Sam Waiting'),
      status: 'pending',
      ...at(600, 30),
    },
  ]);
  expect(ins.error).toBeNull();

  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: en.shell.mainNav });
  if (await nav.isVisible()) await nav.getByRole('link', { name: en.shell.nav.calendar }).click();
  else await page.goto('/admin/calendar');
  await expect(page.getByRole('heading', { level: 1, name: en.calendar.title })).toBeVisible();

  const weekHeading = page.getByRole('heading', { level: 2, name: /Week of/ });
  await expect(weekHeading).toHaveText(
    format(en.calendar.weekLabel, { date: weekDate.format(utc(mondayOf(today))) }),
  );
  await page.getByRole('button', { name: en.calendar.nextWeek }).click();
  await expect(weekHeading).toHaveText(
    format(en.calendar.weekLabel, { date: weekDate.format(utc(nextMonday)) }),
  );

  const grid = page.getByRole('table');
  // Mon–Sat plus the special-day Sunday.
  await expect(grid.getByRole('columnheader')).toHaveCount(8);
  await expect(page.getByText(plural('en', en.calendar.count, 2))).toBeVisible();

  // Both staff in the 10:00 Tuesday slot, named by staff; Lee's is awaiting approval.
  const patChip = grid.getByRole('button', { name: /^Pat Barber: Dana Long, Fade/ });
  const leeChip = grid.getByRole('button', {
    name: /^Lee Stylist: Sam Waiting, Fade.*\(awaiting approval\)$/,
  });
  await expect(patChip).toHaveText('Pat Barber');
  await expect(leeChip).toHaveText('Lee Stylist');
  const patRow = patChip.locator('xpath=ancestor::tr');
  await expect(patRow.getByRole('button')).toHaveCount(2);
  // Pat's 90-minute booking continues through the next two rows.
  await expect(grid.getByText(format(en.calendar.continues, { name: 'Pat Barber' }))).toHaveCount(2);
  await expect(grid.getByText(format(en.calendar.continues, { name: 'Lee Stylist' }))).toHaveCount(0);

  // A chip opens the booking drawer.
  await patChip.click();
  const drawer = page.getByRole('dialog', { name: 'Dana Long' });
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);

  // Mini month: Tuesday is marked as having bookings; picking a day in this week jumps back.
  const month = page.getByRole('region', { name: en.calendar.month.label });
  await expect(
    month.getByRole('button', {
      name: plural('en', en.calendar.month.dayCount, 2, { date: fullDate.format(utc(tuesday)) }),
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: en.calendar.thisWeek }).click();
  await expect(weekHeading).toHaveText(
    format(en.calendar.weekLabel, { date: weekDate.format(utc(mondayOf(today))) }),
  );
  await expect(
    month.getByRole('button', { name: new RegExp(`^${fullDate.format(utc(today))}`) }),
  ).toHaveAttribute('aria-current', 'date');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
