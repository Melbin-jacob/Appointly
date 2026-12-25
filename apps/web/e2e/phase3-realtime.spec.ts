import { en, format } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { admin } from './book-helpers';
import { newOwnerWithBusiness } from './helpers';
import { uniqueEmail } from './mailpit';

/**
 * Phase 3 realtime (ARCHITECTURE §3.10): bookings changed elsewhere (a client booking online, a colleague
 * deciding) appear on open screens without a reload. Staff only hear about their own bookings.
 */
test('booking changes appear live for the owner and the assigned staff member only', async ({
  page,
  browser,
}) => {
  await newOwnerWithBusiness(page, 'Live Cuts');
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const businessId = me.memberships[0]?.businessId ?? '';
  const headers = { 'x-business-id': businessId };
  const addStaff = async (displayName: string) =>
    (
      (await (await page.request.post('/api/v1/staff', { headers, data: { displayName } })).json()) as {
        staff: { id: string };
      }
    ).staff.id;
  const lee = await addStaff('Lee Linked');
  const aisha = await addStaff('Aisha Other');
  const fade = (
    (await (
      await page.request.post('/api/v1/services', {
        headers,
        data: { name: 'Fade', durationMins: 30, staffMode: 'any' },
      })
    ).json()) as { service: { id: string } }
  ).service.id;

  const db = admin();
  const email = uniqueEmail('live-staff');
  const user = await db.auth.admin.createUser({ email, password: 'correct-horse-42', email_confirm: true });
  expect(user.error).toBeNull();
  await db
    .from('staff')
    .update({ user_id: user.data.user?.id ?? '' })
    .eq('id', lee);
  const { data: customers } = await db
    .from('customers')
    .insert([
      { business_id: businessId, name: 'Dana Live' },
      { business_id: businessId, name: 'Omar Elsewhere' },
    ])
    .select('id, name');
  const cid = (n: string) => customers?.find((c) => c.name === n)?.id ?? '';

  // Both screens open before anything is booked.
  await page.goto('/admin/appointments');
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByText(en.appointments.empty.pending)).toBeVisible();

  const ctx = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  const staff = await ctx.newPage();
  await staff.goto('/login');
  await staff.getByLabel(en.auth.email).fill(email);
  await staff.getByLabel(en.auth.password).fill('correct-horse-42');
  await staff.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(staff).toHaveURL(/\/staff$/);
  await expect(staff.getByText(en.portal.requests.empty)).toBeVisible();
  // Give both Realtime subscriptions a moment to join before the first change.
  await page.waitForTimeout(1500);

  // A request for Lee arrives from elsewhere (as an online booking would).
  const start = Date.now() + 3 * 86_400_000;
  const booking = (customer: string, staffId: string, offset: number) => ({
    business_id: businessId,
    customer_id: cid(customer),
    staff_id: staffId,
    service_id: fade,
    status: 'pending',
    starts_at: new Date(start + offset).toISOString(),
    ends_at: new Date(start + offset + 30 * 60_000).toISOString(),
    hold_expires_at: new Date(Date.now() + 20 * 3_600_000).toISOString(),
  });
  expect((await db.from('appointments').insert(booking('Dana Live', lee, 0))).error).toBeNull();
  await expect(panel.getByRole('listitem').filter({ hasText: 'Dana Live' })).toBeVisible();
  await expect(staff.getByRole('list', { name: en.portal.requests.title })).toContainText('Dana Live');

  // Lee accepts in the portal: the owner's pending list empties by itself.
  await staff.getByRole('button', { name: /^Accept Dana Live/ }).click();
  await expect(staff.getByText(en.portal.requests.accepted)).toBeVisible();
  await expect(panel.getByText(en.appointments.empty.pending)).toBeVisible();

  // A request for Aisha: the owner sees it, Lee's portal stays as it is.
  expect(
    (await db.from('appointments').insert(booking('Omar Elsewhere', aisha, 3_600_000))).error,
  ).toBeNull();
  await expect(panel.getByRole('listitem').filter({ hasText: 'Omar Elsewhere' })).toBeVisible();
  await expect(
    panel.getByRole('button', { name: format(en.appointments.acceptLabel, { client: 'Omar Elsewhere' }) }),
  ).toBeVisible();
  await staff.waitForTimeout(1000);
  await expect(staff.getByText(en.portal.requests.empty)).toBeVisible();
  await expect(staff.getByText('Omar Elsewhere')).toHaveCount(0);
  await ctx.close();
});
