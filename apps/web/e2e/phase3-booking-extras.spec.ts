import { en, format, plural } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { admin, detailsAndCode, firstTime, pickDay, shopWithTeam, visitor } from './book-helpers';
import { emailText, uniqueEmail } from './mailpit';

/** Phase 3 booking extras: the waitlist on a fully booked day, and the review after a completed visit. */

/** `ahead` days from today, as YYYY-MM-DD in the shop's zone (the day strip's dates). */
async function shopDay(businessId: string, ahead: number): Promise<string> {
  const { data } = await admin().from('businesses').select('timezone').eq('id', businessId).single();
  const tz = data?.timezone ?? 'UTC';
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(Date.now() + ahead * 86_400_000));
}

test('a fully booked day offers the waitlist; the owner sees the entry and marks it', async ({
  page,
  browser,
}) => {
  const shop = await shopWithTeam(page, 'Waitlist Cuts');
  // Fill Devon's whole day two days out (a block wide enough for any zone).
  const day = await shopDay(shop.businessId, 2);
  const db = admin();
  const { data: blocker } = await db
    .from('customers')
    .insert({ business_id: shop.businessId, name: 'All-day Al' })
    .select('id')
    .single();
  const { data: service } = await db
    .from('services')
    .select('id')
    .eq('business_id', shop.businessId)
    .eq('name', 'Beard trim')
    .single();
  const dayMs = Date.parse(`${day}T12:00:00Z`);
  // Bookings are at most 12 h: four back-to-back blocks from noon UTC the day before to noon UTC after.
  const half = 12 * 3_600_000;
  const { error } = await db.from('appointments').insert(
    [-2, -1, 0, 1].map((i) => ({
      business_id: shop.businessId,
      customer_id: blocker?.id ?? '',
      staff_id: shop.devon,
      service_id: service?.id ?? '',
      starts_at: new Date(dayMs + i * half).toISOString(),
      ends_at: new Date(dayMs + (i + 1) * half).toISOString(),
      status: 'accepted',
    })),
  );
  expect(error).toBeNull();

  const v = await visitor(browser);
  await v.goto(`/book/${shop.slug}`);
  await v.getByRole('button', { name: /Beard trim/ }).click();
  await pickDay(v, 2);
  await expect(v.getByText(en.book.noTimes)).toBeVisible();
  await v.getByRole('button', { name: en.book.waitlist.join }).click();
  await expect(v.getByRole('heading', { name: en.book.waitlist.title })).toBeFocused();
  await expect(v.getByLabel(en.book.waitlist.from)).toHaveValue(day);

  const email = uniqueEmail('waiter');
  await v.getByLabel(en.book.name, { exact: true }).fill('Wendy Waits');
  await v.getByLabel(en.book.email, { exact: true }).fill(email);
  await v.getByLabel(en.book.waitlist.preferredTime).fill('Mornings');
  await v.getByRole('button', { name: en.book.sendCode }).click();
  const code = /\b(\d{6})\b/.exec(await emailText(email, 'booking code'))?.[1] ?? '';
  await v.getByLabel(en.book.code).fill(code);
  await v.getByRole('button', { name: en.book.waitlist.submit }).click();
  await expect(v.getByRole('heading', { name: en.book.waitlist.doneTitle })).toBeVisible();

  // Back to booking and join again for the same day: the verified email is reused (no second code), and the
  // one entry takes the new end date and preferred time.
  await v.getByRole('button', { name: en.book.waitlist.bookInstead }).click();
  await v.getByRole('button', { name: en.book.waitlist.join }).click();
  await v.getByLabel(en.book.name, { exact: true }).fill('Wendy Waits');
  await v.getByLabel(en.book.email, { exact: true }).fill(email);
  const until = await shopDay(shop.businessId, 4);
  await v.getByLabel(en.book.waitlist.to).fill(until);
  await v.getByLabel(en.book.waitlist.preferredTime).fill('After 5 pm');
  await v.getByRole('button', { name: en.book.waitlist.submit }).click();
  await expect(v.getByRole('heading', { name: en.book.waitlist.doneTitle })).toBeVisible();

  // The owner's list.
  await page.goto('/admin/waitlist');
  await expect(page.getByRole('heading', { level: 1, name: en.waitlist.title })).toBeVisible();
  const list = page.getByRole('list', { name: en.waitlist.listLabel });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  const first = list.getByRole('listitem');
  await expect(first).toContainText(format(en.waitlist.wants, { service: 'Beard trim', staff: 'Devon K.' }));
  // A range now ("… – …"), with the new preferred time.
  await expect(first).toContainText(/ – .* · After 5 pm/);
  await expect(first.getByRole('link', { name: email })).toHaveAttribute('href', `mailto:${email}`);

  await first
    .getByRole('button', {
      name: format(en.waitlist.actionLabel, { action: en.waitlist.contacted, name: 'Wendy Waits' }),
    })
    .click();
  await expect(
    page.getByText(format(en.waitlist.saved, { name: 'Wendy Waits', status: en.waitlist.status.notified })),
  ).toBeVisible();
  await expect(first.getByText(en.waitlist.status.notified, { exact: true })).toBeVisible();

  const remove = first.getByRole('button', {
    name: format(en.waitlist.actionLabel, { action: en.waitlist.remove, name: 'Wendy Waits' }),
  });
  await remove.click();
  await first.getByRole('button', { name: en.common.tapAgain }).click();
  await expect(page.getByText(en.waitlist.empty)).toBeVisible();
  await page.getByRole('button', { name: en.waitlist.closed }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByText(en.waitlist.status.expired, { exact: true })).toBeVisible();
});

test('a completed visit emails a review request; the customer rates it once on the manage page', async ({
  page,
  browser,
}) => {
  const shop = await shopWithTeam(page, 'Review Cuts');
  const v = await visitor(browser);
  const email = uniqueEmail('reviewer');
  await v.goto(`/book/${shop.slug}`);
  await v.getByRole('button', { name: /Beard trim/ }).click();
  await pickDay(v, 1);
  await firstTime(v).click();
  await detailsAndCode(v, 'Rita Rates', email);
  await v.getByRole('button', { name: en.book.submit }).click();
  await expect(v.getByRole('heading', { name: en.book.doneTitle })).toBeVisible();

  // The visit happened: accepted, an hour ago.
  const db = admin();
  const { data: appt } = await db
    .from('appointments')
    .select('id')
    .eq('business_id', shop.businessId)
    .single();
  const start = Date.now() - 3_600_000;
  await db
    .from('appointments')
    .update({
      status: 'accepted',
      starts_at: new Date(start).toISOString(),
      ends_at: new Date(start + 15 * 60_000).toISOString(),
    })
    .eq('id', appt?.id ?? '');

  // The owner records the show-up answer.
  await page.goto('/admin/appointments');
  await page.getByRole('tab', { name: en.appointments.tabs.confirmed }).click();
  await page
    .getByRole('button', { name: format(en.appointments.openDetails, { client: 'Rita Rates' }) })
    .click();
  const drawer = page.getByRole('dialog', { name: 'Rita Rates' });
  await drawer
    .getByRole('button', { name: format(en.appointments.showUp.showedLabel, { client: 'Rita Rates' }) })
    .click();
  await expect(drawer.getByText(en.appointments.showUp.saved)).toBeVisible();

  const text = await emailText(email, 'How was your visit');
  const link = /(https?:\/\/\S+\/manage\/\S+)/.exec(text)?.[1] ?? '';
  expect(link).toContain(`/book/${shop.slug}/manage/${appt?.id ?? ''}#`);

  await v.goto(link);
  await expect(v.getByText(en.book.manage.status.completed, { exact: true })).toBeVisible();
  await v.getByRole('button', { name: en.book.manage.review.submit }).click();
  await expect(v.getByText('Choose 1 to 5 stars')).toBeVisible();
  // The stars are a radio group: from the first star, arrow keys move and select.
  await v.getByLabel(plural('en', en.book.manage.review.star, 1)).focus();
  for (let i = 0; i < 3; i++) await v.keyboard.press('ArrowRight');
  await expect(v.getByLabel(plural('en', en.book.manage.review.star, 4))).toBeChecked();
  await v.getByLabel(en.book.manage.review.comment).fill('Sharp lines, quick service.');
  await v.getByRole('button', { name: en.book.manage.review.submit }).click();
  await expect(v.getByText(en.book.manage.review.thanks)).toBeVisible();

  const { data: review } = await db
    .from('reviews')
    .select('rating, comment')
    .eq('appointment_id', appt?.id ?? '')
    .single();
  expect(review).toEqual({ rating: 4, comment: 'Sharp lines, quick service.' });
  await v.reload();
  await expect(v.getByText(en.book.manage.status.completed, { exact: true })).toBeVisible();
  await expect(v.getByRole('heading', { name: en.book.manage.review.title })).toHaveCount(0);
});

test('a waitlist offer link opens the booking page on its service, team member and day (D-20)', async ({
  page,
}) => {
  const db = admin();
  const { data: biz } = await db.from('businesses').select('id').eq('slug', 'mikes-luxury').single();
  const businessId = biz?.id ?? '';
  const { data: staff } = await db
    .from('staff')
    .select('id, staff_services(service_id)')
    .eq('business_id', businessId)
    .eq('display_name', 'Devon K.')
    .single();
  const serviceId = staff?.staff_services[0]?.service_id ?? '';
  const day = await shopDay(businessId, 3);
  await page.goto(`/book/mikes-luxury?service=${serviceId}&date=${day}&staff=${staff?.id ?? ''}`);
  await expect(page.getByRole('heading', { name: en.book.chooseTime })).toBeVisible();
  await expect(page.locator('input[type="date"]')).toHaveValue(day);
  await page.goto(`/book/mikes-luxury?service=not-a-service&date=${day}`);
  await expect(page.getByRole('heading', { name: en.book.chooseTime })).toHaveCount(0);
});
