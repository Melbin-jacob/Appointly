import { en, format, plural } from '@appointly/shared/copy';
import { expect, test } from '@playwright/test';

import { newOwnerWithBusiness } from './helpers';

/** Phase 3: staff page — add listed, edit (role, colour, photo), invite → resend → revoke, two-tap remove. */

// 4×4 opaque PNG: decoded and re-encoded as a 256 px-bounded JPEG by the page before upload.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGPY0aYNRwzEcQBTwhaRBFfD/wAAAABJRU5ErkJggg==',
  'base64',
);

test('owner manages the team: add, edit with photo, invite, resend, revoke, remove', async ({ page }) => {
  await newOwnerWithBusiness(page, 'Staff Cuts');
  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: en.shell.mainNav });
  if (await nav.isVisible()) await nav.getByRole('link', { name: en.shell.nav.staff }).click();
  else await page.goto('/admin/staff');
  await expect(page.getByRole('heading', { level: 1, name: en.staff.title })).toBeVisible();
  await expect(page.getByText(en.staff.empty)).toBeVisible();

  // Add a listed member (no login).
  await page.getByRole('button', { name: en.staff.add }).click();
  const add = page.getByRole('dialog', { name: en.staff.form.addTitle });
  await add.getByLabel(en.staff.form.name).fill('Pat Barber');
  await add.getByLabel(en.staff.form.role).fill('Barber');
  await add.getByRole('button', { name: en.staff.form.save }).click();
  await expect(add).toBeHidden();
  const team = page.getByRole('list', { name: en.staff.teamLabel, exact: true });
  const pat = team.getByRole('listitem').filter({ hasText: 'Pat Barber' });
  await expect(pat).toContainText('Barber');
  await expect(pat).toContainText(en.staff.listedChip);

  // Edit: role, colour and a photo.
  await page.getByRole('button', { name: format(en.staff.editLabel, { name: 'Pat Barber' }) }).click();
  const edit = page.getByRole('dialog', { name: format(en.staff.form.editTitle, { name: 'Pat Barber' }) });
  await edit.getByLabel(en.staff.form.choosePhoto).setInputFiles({
    name: 'pat.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(edit.getByRole('button', { name: en.staff.form.removePhoto })).toBeVisible();
  await edit.getByLabel(en.staff.form.role).fill('Senior Barber');
  await edit.getByLabel(en.staff.form.color).fill('#2a7f62');
  await edit.getByRole('button', { name: en.staff.form.save }).click();
  await expect(edit).toBeHidden();
  await expect(pat).toContainText('Senior Barber');
  const photo = pat.locator('img');
  await expect(photo).toHaveAttribute('src', /staff-photos\/.+/);
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // Invite → link shown.
  await page.getByRole('button', { name: en.staff.invite }).click();
  const invite = page.getByRole('dialog', { name: en.staff.inviteModal.title });
  await invite.getByLabel(en.staff.inviteModal.name).fill('Sam Newhire');
  await invite.getByLabel(en.staff.inviteModal.email).fill('sam.newhire@example.com');
  await invite.getByLabel(en.staff.inviteModal.role).fill('Apprentice');
  await invite.getByRole('button', { name: en.staff.inviteModal.cta }).click();
  await expect(invite.getByText(format(en.staff.inviteModal.ready, { name: 'Sam Newhire' }))).toBeVisible();
  await expect(invite.locator('code')).toContainText('/join/');
  await expect(invite.getByRole('link', { name: en.staff.inviteModal.openEmail })).toHaveAttribute(
    'href',
    /^mailto:sam\.newhire%40example\.com\?subject=/,
  );
  await invite.getByRole('button', { name: en.staff.inviteModal.done }).click();
  await expect(invite).toBeHidden();
  await expect(
    page.getByText(
      `${plural('en', en.staff.summaryActive, 1)} · ${plural('en', en.staff.summaryInvited, 1)}`,
    ),
  ).toBeVisible();

  // Resend → new link; revoke.
  const invites = page.getByRole('list', { name: en.staff.invitesLabel });
  const sam = invites.getByRole('listitem').filter({ hasText: 'Sam Newhire' });
  await expect(sam).toContainText(en.staff.invitePending);
  await page.getByRole('button', { name: format(en.staff.resendLabel, { name: 'Sam Newhire' }) }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sam Newhire' })).toBeVisible();
  await expect(sam.locator('code')).toContainText('/join/');
  await page.getByRole('button', { name: format(en.staff.revokeLabel, { name: 'Sam Newhire' }) }).click();
  await expect(page.getByRole('status')).toHaveText(en.staff.revoked);
  await expect(page.getByText(en.staff.empty)).toBeVisible();

  // Overflow check while the page is full.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Remove access: first tap arms, second confirms.
  await page.getByRole('button', { name: format(en.staff.removeLabel, { name: 'Pat Barber' }) }).click();
  await pat.getByRole('button', { name: en.common.tapAgain }).click();
  await expect(page.getByRole('status')).toHaveText(en.staff.removed);
  await expect(pat).toBeHidden();
  await expect(page.getByRole('list', { name: en.staff.formerLabel })).toContainText('Pat Barber');
});
