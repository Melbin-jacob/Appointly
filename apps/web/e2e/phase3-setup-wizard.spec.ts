import type { PublicBusiness } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { newOwnerWithBusiness } from './helpers';

/** Phase 3: onboarding wizard — hours → services → team → share, and the result is bookable. */
test('a new owner sets hours, services and team, then gets a booking link and QR code', async ({ page }) => {
  const { slug } = await newOwnerWithBusiness(page, 'Wizard Cuts');
  const step = (n: number) => expect(page.getByText(format(en.setup.stepOf, { n, total: 4 }))).toBeVisible();

  // 1. Hours: Monday opens at 10:00, Saturday closed, 15-minute slots.
  await step(1);
  await page.getByLabel(`${en.weekdayNames[0]} ${en.setup.hours.opens}`).fill('10:00');
  await page.getByLabel(format(en.setup.hours.openOn, { day: en.weekdayNames[5] })).uncheck();
  await page.getByLabel(en.setup.hours.slotLength).selectOption('15');
  // A closing time before opening is caught in the form.
  await page.getByLabel(`${en.weekdayNames[1]} ${en.setup.hours.closes}`).fill('08:00');
  await page.getByRole('button', { name: en.setup.saveContinue }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page).toHaveURL(/\/setup\/hours/);
  await page.getByLabel(`${en.weekdayNames[1]} ${en.setup.hours.closes}`).fill('18:00');
  await page.getByRole('button', { name: en.setup.saveContinue }).click();

  // 2. Services: validation, add two, remove one.
  await expect(page).toHaveURL(/\/setup\/services/);
  await step(2);
  await expect(page.getByText(en.setup.services.empty)).toBeVisible();
  await page.getByRole('button', { name: en.setup.services.add }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  const services = page.getByRole('list', { name: en.setup.services.listLabel });
  for (const [name, duration, price] of [
    ['Haircut', '45', '35'],
    ['Beard trim', '15', ''],
  ] as const) {
    await page.getByLabel(en.setup.services.name).fill(name);
    await page.getByLabel(en.setup.services.duration).selectOption(duration);
    await page.getByLabel(en.setup.services.price).fill(price);
    await page.getByRole('button', { name: en.setup.services.add }).click();
    await expect(services.getByText(name)).toBeVisible();
  }
  await expect(services.getByText('45 min · $35.00')).toBeVisible();
  await page.getByRole('button', { name: format(en.setup.services.remove, { name: 'Beard trim' }) }).click();
  await expect(services.getByText('Beard trim')).toBeHidden();
  await page.getByRole('link', { name: en.setup.continue }).click();

  // 3. Team: the owner lists themself; a barber is invited and the link is shown to copy.
  await expect(page).toHaveURL(/\/setup\/team/);
  await step(3);
  await expect(page.getByText(en.setup.team.empty)).toBeVisible();
  const listed = page.getByRole('form', { name: en.setup.team.listedTitle });
  await listed.getByLabel(en.setup.team.name).fill('Sam Owner');
  await listed.getByLabel(en.setup.team.role).fill('Barber');
  await listed.getByRole('button', { name: en.setup.team.add }).click();
  await expect(
    page.getByRole('list', { name: en.setup.team.listLabel }).getByText('Sam Owner'),
  ).toBeVisible();

  const invite = page.getByRole('form', { name: en.setup.team.inviteTitle });
  await invite.getByLabel(en.setup.team.name).fill('Lee');
  await invite.getByLabel(en.setup.team.email).fill(`lee-${slug}@example.com`);
  await invite.getByRole('button', { name: en.setup.team.invite }).click();
  await expect(invite.getByText(/\/join\/[A-Za-z0-9_-]{43}/)).toBeVisible();
  await expect(page.getByRole('list', { name: en.setup.team.pendingLabel }).getByText(/Lee/)).toBeVisible();
  await page.getByRole('link', { name: en.setup.continue }).click();

  // 4. Share: link, QR code and a downloadable SVG; the shop is bookable so no warning.
  await expect(page).toHaveURL(/\/setup\/share/);
  await step(4);
  const link = page.getByRole('textbox', { name: en.setup.share.linkLabel });
  await expect(link).toHaveValue(new RegExp(`/book/${slug}$`));
  const url = await link.inputValue();
  await expect(page.getByRole('img', { name: format(en.setup.share.qrLabel, { url }) })).toBeVisible();
  await expect(page.getByText(en.setup.share.notReady)).toBeHidden();
  const qr = await page.request.get('/admin/setup/qr');
  expect(qr.status()).toBe(200);
  expect(qr.headers()['content-type']).toContain('image/svg+xml');
  expect(await qr.text()).toMatch(/^<svg /);

  await page.getByRole('link', { name: en.setup.share.done }).click();
  await expect(page.getByRole('heading', { name: en.dashboard.title, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: en.setup.dashboardCard.title })).toBeHidden();

  // What customers see matches the wizard.
  const res = await page.request.get(`/api/v1/public/businesses/${slug}`);
  const pub = (await res.json()) as PublicBusiness;
  expect(pub.business.slotMinutes).toBe(15);
  expect(pub.hours.weekdays.find((d) => d.weekday === 0)).toMatchObject({ isOpen: true, openMin: 600 });
  expect(pub.hours.weekdays.find((d) => d.weekday === 5)?.isOpen).toBe(false);
  expect(pub.services.map((s) => s.name)).toEqual(['Haircut']);
  expect(pub.staff.map((s) => s.displayName)).toEqual(['Sam Owner']);
});
