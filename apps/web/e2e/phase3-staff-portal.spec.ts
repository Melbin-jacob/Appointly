import type { Database } from '@appointly/db';
import { en, format } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';
import { uniqueEmail } from './mailpit';

/** Phase 3: staff portal (/staff) for a signed-in staff member, and the owner's sample-data preview. */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}
const notSaved = en.portal.preview.notSaved;

test('owner previews the staff portal with sample data; nothing is saved', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Preview Cuts');
  await page.goto('/admin/staff');
  await page.getByRole('link', { name: en.portal.preview.open }).click();
  await expect(page).toHaveURL(/\/admin\/staff\/preview$/);
  await expect(page.getByRole('note')).toContainText('Devon K.');
  await expect(
    page.getByRole('heading', { level: 1, name: format(en.portal.greeting, { name: 'Devon K.' }) }),
  ).toBeVisible();

  // Requests: the red-badge client and the time-off warning are shown; accepting saves nothing.
  const requests = page.getByRole('list', { name: en.portal.requests.title });
  await expect(requests.getByRole('listitem')).toHaveCount(3);
  await expect(requests.getByRole('listitem').filter({ hasText: 'Riley Risk' })).toContainText('⚠');
  await expect(requests).toContainText(en.portal.warnings.STAFF_OFF);
  await page.getByRole('button', { name: /^Accept Riley Risk/ }).click();
  await expect(page.getByRole('status').first()).toHaveText(`${en.portal.requests.accepted} ${notSaved}`);
  await expect(requests.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('list', { name: en.portal.updates.title })).toContainText(
    en.portal.updates.declined,
  );

  // Show-up card for a booking that started 10 minutes ago.
  const showUp = page.getByRole('region', { name: en.portal.showUp.label });
  await expect(showUp).toContainText(format(en.portal.showUp.question, { client: 'Jordan Lee' }));
  await showUp
    .getByRole('button', { name: format(en.portal.showUp.yesLabel, { client: 'Jordan Lee' }) })
    .click();
  await expect(page.getByRole('status').first()).toHaveText(
    `${format(en.portal.showUp.showed, { client: 'Jordan Lee' })} ${notSaved}`,
  );
  await expect(showUp).toBeHidden();

  // Other tabs render the sample data and save nothing.
  await page.getByRole('tab', { name: en.portal.tabs.appointments }).click();
  await expect(page.getByRole('list', { name: en.portal.appointments.title })).toContainText('Priya Shah');
  await page.getByRole('tab', { name: en.portal.tabs.hours }).click();
  await expect(
    page.getByLabel(format(en.portal.hours.workOn, { day: en.weekdayNames[0] })),
  ).not.toBeChecked();
  await expect(page.getByRole('list', { name: en.portal.timeOff.listLabel })).toContainText('Family trip');
  await page.getByRole('button', { name: en.portal.hours.save }).click();
  await expect(page.getByRole('status').first()).toHaveText(`${en.portal.hours.saved} ${notSaved}`);
  await page.getByRole('tab', { name: en.portal.tabs.services }).click();
  await expect(page.getByRole('checkbox', { name: /Haircut/ })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: /Skin fade/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /Colour/ })).not.toBeChecked();
  await page.getByRole('tab', { name: en.portal.tabs.profile }).click();
  await expect(page.getByLabel(en.staff.form.role)).toHaveValue('Senior Barber');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('a staff member answers requests and show-ups and manages hours, time off, services and profile', async ({
  page,
  browser,
}) => {
  await newOwnerWithBusiness(page, 'Portal Cuts');
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const businessId = me.memberships[0]?.businessId ?? '';
  const headers = { 'x-business-id': businessId };
  const st = await page.request.post('/api/v1/staff', { headers, data: { displayName: 'Lee Linked' } });
  const leeId = ((await st.json()) as { staff: { id: string } }).staff.id;
  const svc = async (data: Record<string, unknown>) =>
    (
      (await (await page.request.post('/api/v1/services', { headers, data })).json()) as {
        service: { id: string };
      }
    ).service.id;
  const fade = await svc({ name: 'Fade', durationMins: 30, staffMode: 'any' });
  await svc({ name: 'Colour', durationMins: 60, staffMode: 'selected', staffIds: [leeId] });
  await svc({ name: 'Perm', durationMins: 60, staffMode: 'selected', staffIds: [leeId] });

  const db = admin();
  const email = uniqueEmail('staff');
  const user = await db.auth.admin.createUser({ email, password: 'correct-horse-42', email_confirm: true });
  expect(user.error).toBeNull();
  await db
    .from('staff')
    .update({ user_id: user.data.user?.id ?? '' })
    .eq('id', leeId);
  const cust = await db
    .from('customers')
    .insert([
      { business_id: businessId, name: 'Dana Request' },
      { business_id: businessId, name: 'Jo Missing' },
    ])
    .select('id, name');
  const cid = (n: string) => cust.data?.find((c) => c.name === n)?.id ?? '';
  // Next Tuesday 10:00 UTC (the test business is in UTC, open Mon–Sat 9–18 by default).
  const now = new Date();
  const tue = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + ((8 - now.getUTCDay()) % 7 || 7),
      10,
    ),
  );
  const started = new Date(Date.now() - 10 * 60_000);
  const base = { business_id: businessId, staff_id: leeId, service_id: fade };
  const ins = await db.from('appointments').insert([
    {
      ...base,
      customer_id: cid('Dana Request'),
      status: 'pending',
      starts_at: tue.toISOString(),
      ends_at: new Date(tue.getTime() + 30 * 60_000).toISOString(),
      hold_expires_at: new Date(Date.now() + 20 * 3_600_000).toISOString(),
    },
    {
      ...base,
      customer_id: cid('Jo Missing'),
      status: 'accepted',
      starts_at: started.toISOString(),
      ends_at: new Date(started.getTime() + 30 * 60_000).toISOString(),
    },
  ]);
  expect(ins.error).toBeNull();

  // Sign in as Lee in a fresh context: /admin sends staff to /staff.
  const ctx = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  const staff = await ctx.newPage();
  await staff.goto('/login');
  await staff.getByLabel(en.auth.email).fill(email);
  await staff.getByLabel(en.auth.password).fill('correct-horse-42');
  await staff.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(staff).toHaveURL(/\/staff$/);
  await expect(
    staff.getByRole('heading', { level: 1, name: format(en.portal.greeting, { name: 'Lee Linked' }) }),
  ).toBeVisible();
  await staff.goto('/admin/clients');
  await expect(staff).toHaveURL(/\/staff$/);

  // Accept the request → it moves to updates and appointments.
  const requests = staff.getByRole('list', { name: en.portal.requests.title });
  await expect(requests).toContainText('Dana Request');
  await staff.getByRole('button', { name: /^Accept Dana Request/ }).click();
  const status = staff.getByRole('status').first();
  await expect(status).toHaveText(en.portal.requests.accepted);
  await expect(staff.getByText(en.portal.requests.empty)).toBeVisible();
  await expect(staff.getByRole('list', { name: en.portal.updates.title })).toContainText('Dana Request');

  // Show-up: Jo did not come.
  const showUp = staff.getByRole('region', { name: en.portal.showUp.label });
  await showUp
    .getByRole('button', { name: format(en.portal.showUp.noLabel, { client: 'Jo Missing' }) })
    .click();
  await expect(status).toHaveText(format(en.portal.showUp.noShow, { client: 'Jo Missing' }));
  await expect(showUp).toBeHidden();
  const jo = await db.from('appointments').select('status').eq('customer_id', cid('Jo Missing')).single();
  expect(jo.data?.status).toBe('no_show');

  await staff.getByRole('tab', { name: en.portal.tabs.appointments }).click();
  await expect(staff.getByRole('list', { name: en.portal.appointments.title })).toContainText('Dana Request');

  // Hours: stop working Saturdays.
  await staff.getByRole('tab', { name: en.portal.tabs.hours }).click();
  await staff.getByLabel(format(en.portal.hours.workOn, { day: en.weekdayNames[5] })).uncheck();
  await staff.getByRole('button', { name: en.portal.hours.save }).click();
  await expect(status).toHaveText(en.portal.hours.saved);
  const sat = await db
    .from('staff_hours')
    .select('is_working')
    .eq('staff_id', leeId)
    .eq('weekday', 5)
    .single();
  expect(sat.data?.is_working).toBe(false);

  // Time off: add one day, then remove it.
  const day = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await staff.getByLabel(en.portal.timeOff.from).fill(day);
  await staff.getByLabel(en.portal.timeOff.reason).fill('Dentist');
  await staff.getByRole('button', { name: en.portal.timeOff.add }).click();
  await expect(status).toHaveText(en.portal.timeOff.added);
  const offList = staff.getByRole('list', { name: en.portal.timeOff.listLabel });
  await expect(offList).toContainText('Dentist');
  await offList.getByRole('button').click();
  await expect(status).toHaveText(en.portal.timeOff.removed);
  await expect(staff.getByText(en.portal.timeOff.empty)).toBeVisible();

  // Services: "any" is locked; untick Perm.
  await staff.getByRole('tab', { name: en.portal.tabs.services }).click();
  await expect(staff.getByRole('checkbox', { name: /Fade/ })).toBeDisabled();
  await staff.getByRole('checkbox', { name: /Perm/ }).uncheck();
  await staff.getByRole('button', { name: en.portal.services.save }).click();
  await expect(status).toHaveText(en.portal.services.saved);
  const links = await db.from('staff_services').select('service_id').eq('staff_id', leeId);
  expect(links.data).toHaveLength(1);

  // Profile.
  await staff.getByRole('tab', { name: en.portal.tabs.profile }).click();
  await expect(staff.getByText(format(en.portal.profile.signedInAs, { email }))).toBeVisible();
  await staff.getByLabel(en.staff.form.role).fill('Colourist');
  await staff.getByRole('button', { name: en.portal.profile.save }).click();
  await expect(status).toHaveText(en.portal.profile.saved);
  await expect(staff.getByText('Colourist').first()).toBeVisible();

  const overflow = await staff.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await ctx.close();
});
