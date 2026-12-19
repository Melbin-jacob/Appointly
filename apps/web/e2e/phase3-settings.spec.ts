import { en, format } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { newOwnerWithBusiness } from './helpers';

/** Phase 3: settings — profile + logo, hours/slot length, special days, cancellation policy, SMS status. */

// 4×4 PNG (gold); the page re-encodes it as a ≤512 px PNG before upload.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGPY0aYNRwzEcQBTwhaRBFfD/wAAAABJRU5ErkJggg==',
  'base64',
);
const DAY = 86_400_000;
const isoIn = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

test('owner edits profile, hours, special days and the cancellation policy', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Settings Cuts');
  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: en.shell.mainNav });
  if (await nav.isVisible()) await nav.getByRole('link', { name: en.shell.nav.settings }).click();
  else await page.goto('/admin/settings');
  await expect(page.getByRole('heading', { level: 1, name: en.settings.title })).toBeVisible();

  // Profile: a bad maps link is refused on the field; a good save renames the business in the shell.
  const profile = page.getByRole('region', { name: en.settings.profile.title });
  await profile.getByLabel(en.settings.profile.name).fill('Settings Cuts Studio');
  await profile.getByLabel(en.settings.profile.maps).fill('http://maps.example.com');
  await profile.getByRole('button', { name: en.settings.profile.save }).click();
  await expect(profile.getByRole('alert')).toBeVisible();
  await profile.getByLabel(en.settings.profile.maps).fill('');
  await profile.getByLabel(en.settings.profile.phone).fill('+1 416 555 0199');
  await profile.getByLabel(en.settings.profile.showPricing).check();
  await profile.getByLabel(en.settings.profile.pricingInfo).fill('Kids under 12: half price');
  await profile.getByRole('button', { name: en.settings.profile.save }).click();
  await expect(profile.getByRole('status')).toHaveText(en.settings.saved);
  await expect(page.getByRole('banner')).toContainText('Settings Cuts Studio');

  // Logo upload.
  await profile.getByLabel(en.settings.profile.chooseLogo).setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(profile.getByRole('button', { name: en.settings.profile.removeLogo })).toBeVisible();
  const logo = profile.locator('img');
  await expect(logo).toHaveAttribute('src', /\/logos\//);
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // Hours: close Mondays, 15-minute slots.
  const hours = page.getByRole('region', { name: en.settings.hours.title });
  const monday = hours.getByLabel(format(en.setup.hours.openOn, { day: en.weekdayNames[0] }));
  await monday.uncheck();
  await hours.getByLabel(en.setup.hours.slotLength).selectOption('15');
  await hours.getByRole('button', { name: en.settings.hours.save }).click();
  await expect(hours.getByRole('status')).toHaveText(en.settings.saved);

  // Special days: open-after-close refused; a closed day and a short day saved; one removed.
  const special = page.getByRole('region', { name: en.settings.special.title });
  await special.getByLabel(en.settings.special.day).fill(isoIn(20));
  await special.getByLabel(en.settings.special.closed).uncheck();
  await special.getByLabel(en.settings.special.opens).fill('15:00');
  await special.getByLabel(en.settings.special.closes).fill('10:00');
  await special.getByRole('button', { name: en.settings.special.add }).click();
  await expect(special.getByRole('alert')).toBeVisible();
  await special.getByLabel(en.settings.special.opens).fill('10:00');
  await special.getByLabel(en.settings.special.closes).fill('14:00');
  await special.getByLabel(en.settings.special.note).fill('Short day');
  await special.getByRole('button', { name: en.settings.special.add }).click();
  const list = special.getByRole('list', { name: en.settings.special.listLabel });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('Short day');
  await expect(list).toContainText('10:00');

  await special.getByLabel(en.settings.special.day).fill(isoIn(30));
  await special.getByLabel(en.settings.special.note).fill('Holiday');
  await special.getByRole('button', { name: en.settings.special.add }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  const holiday = list.getByRole('listitem').filter({ hasText: 'Holiday' });
  await expect(holiday).toContainText(en.settings.special.closedRow);
  await holiday.getByRole('button', { name: /^Remove / }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).not.toContainText('Holiday');

  // Cancellation policy: a fee needs an amount.
  const policy = page.getByRole('region', { name: en.settings.policy.title });
  await policy.getByLabel(en.settings.policy.hoursNotice).fill('12');
  await policy.getByLabel(en.settings.policy.feeType).selectOption('fixed');
  await policy.getByLabel(en.settings.policy.feeAmount, { exact: true }).fill('');
  await policy.getByRole('button', { name: en.settings.policy.save }).click();
  await expect(policy.getByRole('alert')).toBeVisible();
  await policy.getByLabel(en.settings.policy.feeAmount, { exact: true }).fill('20');
  await policy.getByLabel(en.settings.policy.policyText).fill('Please give 12 hours notice.');
  await policy.getByRole('button', { name: en.settings.policy.save }).click();
  await expect(policy.getByRole('status')).toHaveText(en.settings.saved);

  // SMS: status only.
  await expect(page.getByRole('region', { name: en.settings.sms.title })).toContainText(en.settings.sms.off);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Everything persisted.
  await page.reload();
  await expect(
    page.getByRole('region', { name: en.settings.profile.title }).getByLabel(en.settings.profile.phone),
  ).toHaveValue('+1 416 555 0199');
  await expect(
    page
      .getByRole('region', { name: en.settings.hours.title })
      .getByLabel(format(en.setup.hours.openOn, { day: en.weekdayNames[0] })),
  ).not.toBeChecked();
  await expect(
    page.getByRole('region', { name: en.settings.hours.title }).getByLabel(en.setup.hours.slotLength),
  ).toHaveValue('15');
  const policyAfter = page.getByRole('region', { name: en.settings.policy.title });
  await expect(policyAfter.getByLabel(en.settings.policy.hoursNotice)).toHaveValue('12');
  await expect(policyAfter.getByLabel(en.settings.policy.feeAmount, { exact: true })).toHaveValue('20');
});
