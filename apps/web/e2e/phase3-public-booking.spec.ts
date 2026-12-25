import { siteValues } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { admin, detailsAndCode, firstTime, pickDay, shopWithTeam, visitor } from './book-helpers';
import { uniqueEmail } from './mailpit';

/** Phase 3: the public booking page `/book/[slug]` and the manage-by-link page. */
test('a visitor books with a chosen team member, then cancels from the manage link', async ({
  page,
  browser,
}) => {
  const shop = await shopWithTeam(page, 'Book Cuts');
  const v = await visitor(browser);
  await v.goto(`/book/${shop.slug}`);
  await expect(v.getByRole('heading', { level: 1, name: 'Book Cuts' })).toBeVisible();
  await expect(v.getByRole('link', { name: format(en.legal.bookingPrivacy, siteValues()) })).toHaveAttribute(
    'href',
    '/legal/privacy',
  );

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
