import { en, format } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { newOwnerWithBusiness } from './helpers';

/** Phase 3: services page — add with staff assignment, validation, edit, two-tap remove, restore. */
test('owner manages services and who can do them', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Service Cuts');
  const me = (await (await page.request.get('/api/v1/me')).json()) as {
    memberships: { businessId: string }[];
  };
  const headers = { 'x-business-id': me.memberships[0]?.businessId ?? '' };
  for (const displayName of ['Devon K.', 'Aisha M.']) {
    const r = await page.request.post('/api/v1/staff', { headers, data: { displayName } });
    expect(r.status()).toBe(201);
  }

  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: en.shell.mainNav });
  if (await nav.isVisible()) await nav.getByRole('link', { name: en.shell.nav.services }).click();
  else await page.goto('/admin/services');
  await expect(page.getByRole('heading', { level: 1, name: en.services.title })).toBeVisible();
  await expect(page.getByText(en.services.empty)).toBeVisible();

  // Add: "selected" with nobody picked is refused on the field; then pick Aisha.
  await page.getByRole('button', { name: en.services.add }).click();
  const add = page.getByRole('dialog', { name: en.services.form.addTitle });
  await add.getByLabel(en.services.form.name).fill('Skin fade');
  await add.getByLabel(en.services.form.icon).fill('✂️');
  await add.getByLabel(en.services.form.category).fill('Haircuts');
  await add.getByLabel(en.services.form.duration).selectOption('45');
  await add.getByLabel(en.services.form.price).fill('35');
  await add.getByLabel(en.services.form.staffSelected).check();
  await add.getByRole('button', { name: en.services.form.save }).click();
  await expect(add.getByRole('alert')).toBeVisible();
  await add.getByLabel('Aisha M.').check();
  await add.getByRole('button', { name: en.services.form.save }).click();
  await expect(add).toBeHidden();
  await expect(page.getByRole('status')).toHaveText(format(en.services.saved, { name: 'Skin fade' }));

  const list = page.getByRole('list', { name: en.services.listLabel });
  const fade = list.getByRole('listitem').filter({ hasText: 'Skin fade' });
  await expect(fade).toContainText('Haircuts');
  await expect(fade).toContainText('45 min · $35.00');
  await expect(fade).toContainText('Aisha M.');
  await expect(fade).not.toContainText('Devon K.');

  // Edit: clean-up time, price cleared, back to any team member.
  await page.getByRole('button', { name: format(en.services.editLabel, { name: 'Skin fade' }) }).click();
  const edit = page.getByRole('dialog', { name: format(en.services.form.editTitle, { name: 'Skin fade' }) });
  await expect(edit.getByLabel('Aisha M.')).toBeChecked();
  await edit.getByLabel(en.services.form.buffer).selectOption('10');
  await edit.getByLabel(en.services.form.price).fill('');
  await edit.getByLabel(en.services.form.staffAny).check();
  await edit.getByRole('button', { name: en.services.form.save }).click();
  await expect(edit).toBeHidden();
  await expect(fade).toContainText('45 min · +10 min clean-up');
  await expect(fade).not.toContainText('$');
  await expect(fade).toContainText(en.services.anyStaff);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Remove (two taps) → listed as removed → restore.
  await page.getByRole('button', { name: format(en.services.removeLabel, { name: 'Skin fade' }) }).click();
  await fade.getByRole('button', { name: en.common.tapAgain }).click();
  await expect(page.getByRole('status')).toHaveText(format(en.services.removed, { name: 'Skin fade' }));
  await expect(page.getByText(en.services.empty)).toBeVisible();
  const hidden = page.getByRole('list', { name: en.services.hiddenLabel });
  await expect(hidden).toContainText('Skin fade');
  await page.getByRole('button', { name: format(en.services.restoreLabel, { name: 'Skin fade' }) }).click();
  await expect(page.getByRole('status')).toHaveText(format(en.services.restored, { name: 'Skin fade' }));
  await expect(fade).toBeVisible();
  await expect(hidden).toBeHidden();
});
