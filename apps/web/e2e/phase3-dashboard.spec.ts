import type { Database } from '@appointly/db';
import { localDayRange, zonedParts } from '@appointly/shared';
import { en, format, plural } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';

/**
 * Phase 3: owner dashboard. A fresh business gets known bookings (inserted with the service key, as if they
 * had happened), so every figure on the page is predictable.
 */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

test('the dashboard shows today’s figures, the lists and the risk badge', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Dash Cuts');

  // Setup through the API with the owner's own session.
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const businessId = me.memberships[0]?.businessId ?? '';
  const headers = { 'x-business-id': businessId };
  const biz = (await (await page.request.get('/api/v1/business', { headers })).json()) as {
    business: { timezone: string };
  };
  const svc = await page.request.post('/api/v1/services', {
    headers,
    data: { name: 'Fade', durationMins: 30, price: 40, staffMode: 'any' },
  });
  const serviceId = ((await svc.json()) as { service: { id: string } }).service.id;
  const st = await page.request.post('/api/v1/staff', {
    headers,
    data: { displayName: 'Pat Barber', color: '#2F6F8F' },
  });
  const staffId = ((await st.json()) as { staff: { id: string } }).staff.id;

  // Bookings: one done earlier today, one pending later today, a risky client in two days with 2 past no-shows.
  const db = admin();
  const customer = async (name: string) =>
    (await db.from('customers').insert({ business_id: businessId, name }).select('id').single()).data?.id ??
    '';
  const dana = await customer('Dana Done');
  const riley = await customer('Riley Risk');
  const now = Date.now();
  const tz = biz.business.timezone;
  const day = localDayRange(zonedParts(new Date(now), tz).date, tz);
  const [dayStart, dayEnd] = [Date.parse(day.from), Date.parse(day.to)];
  const at = (ms: number, mins = 1) => ({
    starts_at: new Date(ms).toISOString(),
    ends_at: new Date(ms + mins * 60_000).toISOString(),
  });
  const rows = [
    { customer_id: dana, status: 'completed' as const, ...at(dayStart + (now - dayStart) / 2) },
    { customer_id: dana, status: 'pending' as const, ...at(now + (dayEnd - now) / 2) },
    { customer_id: riley, status: 'no_show' as const, ...at(now - 3 * 86_400_000, 30) },
    { customer_id: riley, status: 'no_show' as const, ...at(now - 4 * 86_400_000, 30) },
    { customer_id: riley, status: 'accepted' as const, ...at(dayEnd + 86_400_000 + 3_600_000, 30) },
  ];
  const { error } = await db
    .from('appointments')
    .insert(rows.map((r) => ({ business_id: businessId, staff_id: staffId, service_id: serviceId, ...r })));
  expect(error).toBeNull();

  await page.goto('/admin');
  const stats = page.getByRole('region', { name: en.dashboard.statsLabel });
  const stat = (label: string) => stats.getByRole('term').filter({ hasText: label }).locator('xpath=..');
  await expect(stat(en.dashboard.stats.revenueToday)).toContainText('$40.00');
  await expect(stat(en.dashboard.stats.appointmentsToday)).toContainText('2');
  await expect(stat(en.dashboard.stats.appointmentsToday)).toContainText(
    format(en.dashboard.stats.appointmentsHint, { n: 1 }),
  );
  // 2 no-shows of 3 finished bookings in the last 30 days.
  await expect(stat(en.dashboard.stats.noShowRate)).toContainText('67%');
  await expect(stat(en.dashboard.stats.rating)).toContainText(en.dashboard.stats.ratingNone);

  // Today: both of today's bookings, with service, staff and status.
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  await expect(panel.getByText(en.status.completed, { exact: true })).toBeVisible();
  await expect(panel.getByText(en.status.pending, { exact: true })).toBeVisible();
  await expect(panel.getByText('Pat Barber').first()).toBeVisible();
  await expect(panel.getByText('Fade').first()).toBeVisible();

  // Pending count on the tab; keyboard navigation between tabs.
  const pendingTab = page.getByRole('tab', { name: new RegExp(en.dashboard.tabs.pending) });
  await expect(pendingTab.getByLabel(format(en.dashboard.pendingCount, { n: '1' }))).toBeVisible();
  await page.getByRole('tab', { name: en.dashboard.tabs.today }).focus();
  await page.keyboard.press('ArrowRight');
  const upcomingTab = page.getByRole('tab', { name: en.dashboard.tabs.upcoming });
  await expect(upcomingTab).toBeFocused();
  await expect(upcomingTab).toHaveAttribute('aria-selected', 'true');

  // Upcoming: today's pending one and Riley, flagged after two no-shows.
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  await expect(panel.getByText('Riley Risk')).toBeVisible();
  await expect(panel.getByText(plural('en', en.dashboard.riskBadge, 2))).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(pendingTab).toHaveAttribute('aria-selected', 'true');
  await expect(panel.getByRole('listitem')).toHaveCount(1);
  await expect(panel.getByText('Dana Done')).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('a lapsed subscription shows that online booking is paused', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Lapsed Cuts');
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const businessId = me.memberships[0]?.businessId ?? '';
  const paused = format(en.notify.owner.trialEndedBody, { business: 'Lapsed Cuts' });

  await page.goto('/admin');
  await expect(page.getByText(paused)).toHaveCount(0);

  // Billing state is server-managed (webhook / cron); set it as they would.
  const { error } = await admin()
    .from('businesses')
    .update({ subscription_status: 'restricted' })
    .eq('id', businessId);
  expect(error).toBeNull();
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: paused })).toBeVisible();
});
