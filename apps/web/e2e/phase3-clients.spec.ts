import type { Database } from '@appointly/db';
import { en, format, plural } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { newOwnerWithBusiness } from './helpers';

/** Phase 3: clients list + detail (history, reliability, notes, tags, block) and the CSV export. */
function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase env missing (playwright.config.ts)');
  return createClient<Database>(url, key, { auth: { persistSession: false } });
}

test('owner finds a client, reads their history and manages tags, notes and blocking', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Client Cuts');
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const businessId = me.memberships[0]?.businessId ?? '';
  const headers = { 'x-business-id': businessId };
  const svc = await page.request.post('/api/v1/services', {
    headers,
    data: { name: 'Fade', durationMins: 30, staffMode: 'any' },
  });
  const serviceId = ((await svc.json()) as { service: { id: string } }).service.id;
  const st = await page.request.post('/api/v1/staff', { headers, data: { displayName: 'Pat Barber' } });
  const staffId = ((await st.json()) as { staff: { id: string } }).staff.id;

  const db = admin();
  const cust = await db
    .from('customers')
    .insert([
      { business_id: businessId, name: 'Riley Risk', phone: '+14165550111', email: 'riley@example.com' },
      { business_id: businessId, name: 'Ana Plain' },
    ])
    .select('id, name');
  const id = (name: string) => cust.data?.find((c) => c.name === name)?.id ?? '';
  const DAY = 86_400_000;
  const past = (days: number) => {
    const start = Date.now() - days * DAY;
    return { starts_at: new Date(start).toISOString(), ends_at: new Date(start + 30 * 60_000).toISOString() };
  };
  const base = { business_id: businessId, service_id: serviceId, staff_id: staffId };
  const ins = await db.from('appointments').insert([
    { ...base, customer_id: id('Riley Risk'), status: 'no_show', ...past(10) },
    { ...base, customer_id: id('Riley Risk'), status: 'no_show', ...past(20) },
    { ...base, customer_id: id('Riley Risk'), status: 'completed', ...past(30) },
    { ...base, customer_id: id('Ana Plain'), status: 'completed', ...past(5) },
  ]);
  expect(ins.error).toBeNull();

  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: en.shell.mainNav });
  if (await nav.isVisible()) await nav.getByRole('link', { name: en.shell.nav.clients }).click();
  else await page.goto('/admin/clients');
  await expect(page.getByRole('heading', { level: 1, name: en.clients.title })).toBeVisible();

  const list = page.getByRole('region', { name: en.clients.title });
  await expect(list.getByRole('link')).toHaveCount(2);
  await page.getByRole('searchbox', { name: en.clients.search }).fill('ril');
  await expect(list.getByRole('link')).toHaveCount(1);
  const riley = list.getByRole('link', { name: /Riley Risk/ });
  await expect(riley).toContainText('⚠ 2 no-shows');
  await expect(riley).toContainText(plural('en', en.clients.visits, 3));
  await page.getByRole('searchbox', { name: en.clients.search }).fill('nobody here');
  await expect(list.getByText(format(en.clients.noMatches, { q: 'nobody here' }))).toBeVisible();

  // CSV export (owner).
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.clients.export }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('clients.csv');
  const path = await download.path();
  const { readFile } = await import('node:fs/promises');
  expect(await readFile(path, 'utf8')).toContain('Riley Risk');

  // Detail.
  await page.getByRole('searchbox', { name: en.clients.search }).fill('riley');
  await list.getByRole('link', { name: /Riley Risk/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Riley Risk' })).toBeVisible();
  const stats = page.getByRole('region', { name: en.clients.stats.label });
  const stat = (label: string) => stats.getByRole('term').filter({ hasText: label }).locator('xpath=..');
  await expect(stat(en.clients.stats.noShows)).toContainText('2');
  await expect(stat(en.clients.stats.noShowRate)).toContainText('67%');
  await expect(page.getByRole('link', { name: 'riley@example.com' })).toHaveAttribute(
    'href',
    'mailto:riley@example.com',
  );
  const history = page.getByRole('region', { name: en.clients.history });
  await expect(history.getByRole('listitem')).toHaveCount(3);
  await expect(history.getByText(en.status.no_show, { exact: true })).toHaveCount(2);

  // Tags: add, then remove.
  const tags = page.getByRole('region', { name: en.clients.tags });
  await tags.getByLabel(en.clients.newTag).fill('VIP');
  await tags.getByRole('button', { name: en.clients.addTag }).click();
  await expect(tags.getByRole('listitem').filter({ hasText: 'VIP' })).toBeVisible();
  await tags.getByRole('button', { name: format(en.clients.removeTag, { tag: 'VIP' }) }).click();
  await expect(tags.getByText(en.clients.tagsEmpty)).toBeVisible();

  // Notes.
  const notes = page.getByRole('region', { name: en.clients.notes });
  await notes.getByLabel(en.clients.newNote).fill('Prefers mornings');
  await notes.getByRole('button', { name: en.clients.addNote }).click();
  await expect(notes.getByRole('listitem').filter({ hasText: 'Prefers mornings' })).toBeVisible();
  await expect(notes.getByLabel(en.clients.newNote)).toHaveValue('');

  // Block from booking online, then unblock.
  const block = page.getByRole('region', { name: en.clients.block.title });
  await block.getByRole('button', { name: en.clients.block.open }).click();
  await block.getByLabel(en.clients.block.reason).fill('Two no-shows');
  await block.getByRole('button', { name: en.clients.block.confirm }).click();
  await expect(
    block.getByText(format(en.clients.block.blockedReason, { reason: 'Two no-shows' })),
  ).toBeVisible();
  await expect(page.getByText(en.clients.blocked, { exact: true })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByRole('link', { name: en.clients.backToList }).click();
  await expect(list.getByRole('link', { name: /Riley Risk/ })).toContainText(en.clients.blocked);
  await list.getByRole('link', { name: /Riley Risk/ }).click();
  await block.getByRole('button', { name: en.clients.block.unblock }).click();
  await expect(block.getByRole('button', { name: en.clients.block.open })).toBeVisible();
});
