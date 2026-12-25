import { en, format, plural } from '@appointly/shared/copy';
import { type Browser, expect, type Page, test } from '@playwright/test';

import { admin, visitor } from './book-helpers';
import { newOwnerWithBusiness } from './helpers';
import { emailsTo, emailText, linkFromEmail, uniqueEmail } from './mailpit';

/**
 * Phase 3 gate journey, end to end through the real screens: an owner signs up and runs the setup wizard, invites
 * a barber who joins from the link, a client books online, the barber accepts, the client misses two visits
 * (the barber answers the show-up check ✕), and the client's next request carries the red "2 no-shows" badge —
 * for the barber deciding it and for the owner.
 */
test.describe.configure({ timeout: 240_000 });

const CLIENT = 'Riley Journey';

/** Days ahead (in the day strip, 0 = today) that fall on Monday–Friday in UTC, the test business's zone. */
function weekdaysAhead(count: number): number[] {
  const out: number[] = [];
  const now = new Date();
  for (let ahead = 2; out.length < count; ahead++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ahead));
    if (d.getUTCDay() >= 1 && d.getUTCDay() <= 5) out.push(ahead);
  }
  return out;
}

/** The client books Haircut on the given day from their own browser; the code is the one just sent. */
async function bookOnline(browser: Browser, slug: string, email: string, ahead: number) {
  const v = await visitor(browser);
  await v.goto(`/book/${slug}`);
  await v.getByRole('button', { name: /Haircut/ }).click();
  // Lee is the only one offering it, so the team-member step is skipped.
  await expect(v.getByRole('heading', { name: en.book.chooseTime })).toBeFocused();
  await v.getByRole('list', { name: en.book.day }).getByRole('button').nth(ahead).click();
  await v
    .getByRole('button', { name: /^\d{1,2}:\d{2}/ })
    .first()
    .click();
  await v.getByLabel(en.book.name, { exact: true }).fill(CLIENT);
  await v.getByLabel(en.book.email, { exact: true }).fill(email);
  const codesBefore = (await emailsTo(email)).filter((m) => m.Subject.includes('booking code')).length;
  await v.getByRole('button', { name: en.book.sendCode }).click();
  await expect
    .poll(async () => (await emailsTo(email)).filter((m) => m.Subject.includes('booking code')).length, {
      timeout: 20_000,
    })
    .toBeGreaterThan(codesBefore);
  const code = /\b(\d{6})\b/.exec(await emailText(email, 'booking code'))?.[1] ?? '';
  await v.getByLabel(en.book.code).fill(code);
  await v.getByRole('button', { name: en.book.submit }).click();
  await expect(v.getByRole('heading', { name: en.book.doneTitle })).toBeVisible();
  await v.context().close();
}

async function acceptAll(staff: Page, n: number) {
  await staff.goto('/staff');
  const requests = staff.getByRole('list', { name: en.portal.requests.title });
  for (let i = 0; i < n; i++) {
    await expect(requests.getByRole('listitem')).toHaveCount(n - i);
    await staff
      .getByRole('button', { name: new RegExp(`^Accept ${CLIENT}`) })
      .first()
      .click();
    await expect(staff.getByRole('status').first()).toHaveText(en.portal.requests.accepted);
  }
  await expect(staff.getByText(en.portal.requests.empty)).toBeVisible();
}

test('signup → setup → invite → join → book → accept → no-show → badge on the next request', async ({
  page,
  browser,
}) => {
  // Owner: sign up, then the wizard — default hours, one service, invite Lee.
  const { slug } = await newOwnerWithBusiness(page, 'Journey Cuts');
  await page.getByRole('button', { name: en.setup.saveContinue }).click();
  await expect(page).toHaveURL(/\/setup\/services/);
  await page.getByLabel(en.setup.services.name).fill('Haircut');
  await page.getByLabel(en.setup.services.duration).selectOption('30');
  await page.getByLabel(en.setup.services.price).fill('40');
  await page.getByRole('button', { name: en.setup.services.add }).click();
  await expect(
    page.getByRole('list', { name: en.setup.services.listLabel }).getByText('Haircut'),
  ).toBeVisible();
  await page.getByRole('link', { name: en.setup.continue }).click();
  await expect(page).toHaveURL(/\/setup\/team/);
  const leeEmail = uniqueEmail('journey-lee');
  const invite = page.getByRole('form', { name: en.setup.team.inviteTitle });
  await invite.getByLabel(en.setup.team.name).fill('Lee Barber');
  await invite.getByLabel(en.setup.team.email).fill(leeEmail);
  await invite.getByRole('button', { name: en.setup.team.invite }).click();
  const link = (await invite.getByText(/\/join\/[A-Za-z0-9_-]{43}/).textContent()) ?? '';
  const joinPath = new URL(/https?:\/\/\S+\/join\/[A-Za-z0-9_-]{43}/.exec(link)?.[0] ?? '').pathname;
  await page.getByRole('link', { name: en.setup.continue }).click();
  await expect(page).toHaveURL(/\/setup\/share/);

  // Lee joins from the link: new account, confirm, keep the default Mon–Fri 9–5, accept.
  const staffCtx = await browser.newContext({
    extraHTTPHeaders: { 'x-forwarded-for': `198.51.100.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  const staff = await staffCtx.newPage();
  await staff.goto(joinPath);
  await staff.getByRole('link', { name: en.join.createAccount }).click();
  await staff.getByLabel(en.auth.password).fill('correct-horse-42');
  await staff.getByRole('button', { name: en.auth.signUpCta }).click();
  await expect(staff.getByRole('heading', { name: en.auth.checkEmailTitle })).toBeVisible();
  await staff.goto(await linkFromEmail(leeEmail, '/auth/confirm'));
  await expect(staff.getByRole('heading', { name: en.join.profileTitle })).toBeVisible();
  await staff.getByRole('button', { name: en.join.cta }).click();
  await expect(staff).toHaveURL(/\/staff\?welcome=1$/);

  // The client books twice; Lee accepts both.
  const clientEmail = uniqueEmail('journey-client');
  const [day1, day2, day3] = weekdaysAhead(3);
  await bookOnline(browser, slug, clientEmail, day1 ?? 2);
  await bookOnline(browser, slug, clientEmail, day2 ?? 3);
  await acceptAll(staff, 2);

  // Time passes: both visits are now in the past (simulated by moving them), so the show-up check is due.
  const db = admin();
  const { data: biz } = await db.from('businesses').select('id').eq('slug', slug).single();
  const { data: visits } = await db
    .from('appointments')
    .select('id')
    .eq('business_id', biz?.id ?? '')
    .eq('status', 'accepted')
    .order('starts_at');
  expect(visits).toHaveLength(2);
  for (const [i, v] of (visits ?? []).entries()) {
    const start = new Date(Date.now() - (3 - i) * 3_600_000);
    const moved = await db
      .from('appointments')
      .update({
        starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
      })
      .eq('id', v.id);
    expect(moved.error).toBeNull();
  }

  // Lee answers ✕ twice from the portal's show-up card.
  await staff.goto('/staff');
  const showUp = staff.getByRole('region', { name: en.portal.showUp.label });
  for (let i = 0; i < 2; i++) {
    await expect(showUp).toContainText(format(en.portal.showUp.question, { client: CLIENT }));
    await showUp.getByRole('button', { name: format(en.portal.showUp.noLabel, { client: CLIENT }) }).click();
    await expect(staff.getByRole('status').first()).toHaveText(
      format(en.portal.showUp.noShow, { client: CLIENT }),
    );
  }
  await expect(showUp).toBeHidden();

  // The next request carries the red badge — for Lee deciding it, and for the owner.
  await bookOnline(browser, slug, clientEmail, day3 ?? 4);
  const badge = plural('en', en.dashboard.riskBadge, 2);
  await staff.goto('/staff');
  const request = staff.getByRole('list', { name: en.portal.requests.title }).getByRole('listitem');
  await expect(request).toHaveCount(1);
  await expect(request).toContainText(CLIENT);
  await expect(request.getByText(badge)).toBeVisible();

  await page.goto('/admin/appointments');
  const row = page.getByRole('tabpanel').getByRole('listitem').filter({ hasText: CLIENT });
  await expect(row.getByText(badge)).toBeVisible();
  await page.goto('/admin/clients');
  await expect(page.getByRole('main').getByText(CLIENT)).toBeVisible();
  await staffCtx.close();
});
