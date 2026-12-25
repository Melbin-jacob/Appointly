import type { Database } from '@appointly/db';
import { en, format, plural } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';
import { uniqueEmail } from './mailpit';

/**
 * Phase 3: Appointments screen. Status tabs, pending routing ("⏳ Waiting for X" + "Decide myself" when the
 * staff member has a login, ✓/✕ when not), the detail drawer with show-up and cancel, and the risk badge.
 */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

test('owner works through requests, show-up and cancellation', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Appt Cuts');
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const businessId = me.memberships[0]?.businessId ?? '';
  const headers = { 'x-business-id': businessId };
  const svc = await page.request.post('/api/v1/services', {
    headers,
    data: { name: 'Fade', durationMins: 30, price: 40, staffMode: 'any' },
  });
  const serviceId = ((await svc.json()) as { service: { id: string } }).service.id;
  const newStaff = async (displayName: string) => {
    const res = await page.request.post('/api/v1/staff', { headers, data: { displayName } });
    return ((await res.json()) as { staff: { id: string } }).staff.id;
  };
  const pat = await newStaff('Pat Plain');
  const lee = await newStaff('Lee Linked');

  // Lee has a login (as if they had accepted an invite): their requests are theirs to decide.
  const db = admin();
  const user = await db.auth.admin.createUser({
    email: uniqueEmail('staff'),
    password: 'correct-horse-42',
    email_confirm: true,
  });
  expect(user.error).toBeNull();
  const linked = await db
    .from('staff')
    .update({ user_id: user.data.user?.id ?? '' })
    .eq('id', lee);
  expect(linked.error).toBeNull();

  const customer = async (name: string) =>
    (await db.from('customers').insert({ business_id: businessId, name }).select('id').single()).data?.id ??
    '';
  const dana = await customer('Dana Direct');
  const sam = await customer('Sam Routed');
  const riley = await customer('Riley Risk');
  const now = Date.now();
  const at = (ms: number) => ({
    starts_at: new Date(ms).toISOString(),
    ends_at: new Date(ms + 30 * 60_000).toISOString(),
  });
  const DAY = 86_400_000;
  const rows = [
    { staff_id: pat, customer_id: dana, status: 'pending' as const, ...at(now + 2 * DAY) },
    { staff_id: lee, customer_id: sam, status: 'pending' as const, ...at(now + 3 * DAY) },
    { staff_id: pat, customer_id: riley, status: 'no_show' as const, ...at(now - 3 * DAY) },
    { staff_id: pat, customer_id: riley, status: 'no_show' as const, ...at(now - 4 * DAY) },
    { staff_id: pat, customer_id: riley, status: 'accepted' as const, ...at(now - 60 * 60_000) },
  ];
  const { error } = await db
    .from('appointments')
    .insert(rows.map((r) => ({ business_id: businessId, service_id: serviceId, ...r })));
  expect(error).toBeNull();

  // Reachable from the main navigation.
  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: en.shell.mainNav });
  if (await nav.isVisible()) {
    await nav.getByRole('link', { name: en.shell.nav.appointments }).click();
  } else {
    await page.goto('/admin/appointments');
  }
  await expect(page.getByRole('heading', { level: 1, name: en.appointments.title })).toBeVisible();

  const panel = page.getByRole('tabpanel');
  const row = (name: string) => panel.getByRole('listitem').filter({ hasText: name });
  const pendingTab = page.getByRole('tab', { name: new RegExp(en.appointments.tabs.pending) });
  await expect(pendingTab).toHaveAttribute('aria-selected', 'true');
  await expect(pendingTab.getByLabel(format(en.dashboard.pendingCount, { n: '2' }))).toBeVisible();

  // Pat has no login: the owner decides directly.
  const danaRow = row('Dana Direct');
  await expect(danaRow.getByText(format(en.appointments.waitingFor, { name: 'Pat Plain' }))).toHaveCount(0);
  await danaRow
    .getByRole('button', { name: format(en.appointments.acceptLabel, { client: 'Dana Direct' }) })
    .click();
  await expect(row('Dana Direct')).toHaveCount(0);

  // Lee has a login: "⏳ Waiting for Lee Linked", and the owner may override.
  const samRow = row('Sam Routed');
  await expect(samRow.getByText(format(en.appointments.waitingFor, { name: 'Lee Linked' }))).toBeVisible();
  await expect(samRow.getByRole('button', { name: /Accept/ })).toHaveCount(0);
  await samRow.getByRole('button', { name: en.appointments.decideMyself }).click();
  await samRow
    .getByRole('button', { name: format(en.appointments.declineLabel, { client: 'Sam Routed' }) })
    .click();
  await expect(panel.getByText(en.appointments.empty.pending)).toBeVisible();

  await page.getByRole('tab', { name: en.appointments.tabs.declined }).click();
  await expect(row('Sam Routed')).toBeVisible();

  // Confirmed: Riley (flagged after two no-shows) started an hour ago, then Dana.
  await page.getByRole('tab', { name: en.appointments.tabs.confirmed }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  await expect(panel.getByRole('listitem').first()).toContainText('Riley Risk');
  await expect(row('Riley Risk').getByText(plural('en', en.dashboard.riskBadge, 2))).toBeVisible();

  // Drawer: record the show-up answer.
  await panel
    .getByRole('button', { name: format(en.appointments.openDetails, { client: 'Riley Risk' }) })
    .click();
  const drawer = page.getByRole('dialog', { name: 'Riley Risk' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(plural('en', en.appointments.drawer.riskHint, 2))).toBeVisible();
  await expect(
    drawer.getByRole('heading', { name: format(en.appointments.showUp.ask, { client: 'Riley Risk' }) }),
  ).toBeVisible();
  // Started already: it can no longer be cancelled.
  await expect(drawer.getByRole('button', { name: en.appointments.cancel.open })).toHaveCount(0);
  await drawer
    .getByRole('button', { name: format(en.appointments.showUp.noShowLabel, { client: 'Riley Risk' }) })
    .click();
  await expect(drawer.getByText(en.appointments.showUp.saved)).toBeVisible();
  await expect(drawer.getByText(en.status.no_show, { exact: true })).toBeVisible();
  await expect(drawer.getByRole('button', { name: en.appointments.showUp.markDone })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(row('Riley Risk')).toHaveCount(0);

  // Drawer: cancel Dana's confirmed booking with a reason.
  await panel
    .getByRole('button', { name: format(en.appointments.openDetails, { client: 'Dana Direct' }) })
    .click();
  const danaDrawer = page.getByRole('dialog', { name: 'Dana Direct' });
  await danaDrawer.getByRole('button', { name: en.appointments.cancel.open }).click();
  await danaDrawer.getByLabel(en.appointments.cancel.reason).fill('Barber is ill');
  await danaDrawer.getByRole('button', { name: en.appointments.cancel.confirm }).click();
  await expect(
    danaDrawer.getByText(format(en.appointments.cancel.done, { client: 'Dana Direct' })),
  ).toBeVisible();
  await expect(
    danaDrawer.getByText(format(en.appointments.drawer.cancelReason, { reason: 'Barber is ill' })),
  ).toBeVisible();
  await danaDrawer.getByRole('button', { name: en.appointments.drawer.close }).click();
  await expect(panel.getByText(en.appointments.empty.confirmed)).toBeVisible();

  await page.getByRole('tab', { name: en.appointments.tabs.cancelled }).click();
  await expect(row('Dana Direct')).toBeVisible();
  await page.getByRole('tab', { name: en.appointments.tabs.done }).click();
  // Newest first: the no-show recorded today, then the two older ones.
  await expect(panel.getByRole('listitem')).toHaveCount(3);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
