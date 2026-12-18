import type { Database } from '@appointly/db';
import { addDaysIso, zonedParts } from '@appointly/shared';
import { en, errorCopy, format } from '@appointly/shared/copy';
import { expect, type Locator, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';

/**
 * Phase 3: New / Edit booking modal. Free times come from the server (packages/availability); a time taken
 * while the form is open comes back as SLOT_TAKEN on the time field; editing offers the booking's own time.
 */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

/** The next business-local date at least 2 days ahead on `weekday` (0 = Monday … 6 = Sunday). */
function nextLocal(tz: string, weekday: number): string {
  const today = zonedParts(new Date(), tz).date;
  for (let i = 2; i < 10; i++) {
    const d = addDaysIso(today, i);
    if ((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7 === weekday) return d;
  }
  throw new Error('unreachable');
}

const timeGroup = (dialog: Locator) => dialog.getByRole('group', { name: en.bookingForm.time });

test('owner books, survives a taken slot, and reschedules', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Modal Cuts');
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
    data: { name: 'Fade', durationMins: 30, price: 40, staffMode: 'any' },
  });
  const serviceId = ((await svc.json()) as { service: { id: string } }).service.id;
  const st = await page.request.post('/api/v1/staff', { headers, data: { displayName: 'Pat Barber' } });
  const staffId = ((await st.json()) as { staff: { id: string } }).staff.id;
  const db = admin();
  const jordan = await db
    .from('customers')
    .insert({ business_id: businessId, name: 'Jordan Existing', phone: '+14165550100' })
    .select('id')
    .single();
  expect(jordan.error).toBeNull();
  const tuesday = nextLocal(tz, 1);

  await page.goto('/admin/appointments');
  await page.getByRole('button', { name: en.bookingForm.open }).click();
  const dialog = page.getByRole('dialog', { name: en.bookingForm.newTitle });
  await expect(dialog).toBeVisible();

  // Sunday is closed by default: no times, the shop's message instead.
  await dialog.getByLabel(en.bookingForm.date).fill(nextLocal(tz, 6));
  await expect(dialog.getByText(en.bookingForm.closed)).toBeVisible();

  // Existing client found by search; first free time on Tuesday.
  await dialog.getByRole('searchbox', { name: en.bookingForm.search }).fill('Jord');
  await dialog.getByRole('button', { name: /Jordan Existing/ }).click();
  await expect(dialog.getByText('✓ Jordan Existing')).toBeVisible();
  await dialog.getByLabel(en.bookingForm.date).fill(tuesday);
  const times = timeGroup(dialog);
  await expect(times.locator('label').first()).toBeVisible();
  await times.locator('label').first().click();
  await dialog.getByRole('button', { name: en.bookingForm.save }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(format(en.bookingForm.created, { client: 'Jordan Existing' }))).toBeVisible();
  const panel = page.getByRole('tabpanel');
  await expect(page.getByRole('tab', { name: en.appointments.tabs.confirmed })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(panel.getByText('Jordan Existing')).toBeVisible();

  // A new client; the picked time is taken by someone else before saving → SLOT_TAKEN on the time field.
  await page.getByRole('button', { name: en.bookingForm.open }).click();
  await dialog.getByText(en.bookingForm.newClient, { exact: true }).click();
  await dialog.getByLabel(en.bookingForm.name).fill('Kim New');
  await dialog.getByLabel(en.bookingForm.date).fill(tuesday);
  const second = times.locator('label').nth(1);
  await second.click();
  const takenAt = (await second.locator('input').getAttribute('value')) ?? '';
  const other = await db
    .from('customers')
    .insert({ business_id: businessId, name: 'Walk In' })
    .select('id')
    .single();
  const clash = await db.from('appointments').insert({
    business_id: businessId,
    staff_id: staffId,
    service_id: serviceId,
    customer_id: other.data?.id ?? '',
    status: 'accepted',
    starts_at: takenAt,
    ends_at: new Date(Date.parse(takenAt) + 30 * 60_000).toISOString(),
  });
  expect(clash.error).toBeNull();
  await dialog.getByRole('button', { name: en.bookingForm.save }).click();
  await expect(times.getByRole('alert')).toHaveText(errorCopy('SLOT_TAKEN'));
  await expect(times.locator(`input[value="${takenAt}"]`)).toHaveCount(0);
  await dialog.getByRole('button', { name: en.bookingForm.cancel }).click();
  await expect(dialog).toHaveCount(0);

  // Edit Jordan's booking from the drawer: their own time is offered; move it to the last free time.
  await panel
    .getByRole('button', { name: format(en.appointments.openDetails, { client: 'Jordan Existing' }) })
    .click();
  const drawer = page.getByRole('dialog', { name: 'Jordan Existing' });
  const before = await drawer.locator('time').first().textContent();
  await drawer.getByRole('button', { name: en.bookingForm.edit }).click();
  const edit = page.getByRole('dialog', { name: en.bookingForm.editTitle });
  await expect(edit.getByText('Jordan Existing')).toBeVisible();
  await expect(timeGroup(edit).locator('input:checked')).toHaveCount(1);
  await timeGroup(edit).locator('label').last().click();
  await edit.getByRole('button', { name: en.bookingForm.saveEdit }).click();
  await expect(edit).toHaveCount(0);
  await expect(drawer.getByText(en.bookingForm.saved)).toBeVisible();
  await expect(drawer.locator('time').first()).not.toHaveText(before ?? '');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
