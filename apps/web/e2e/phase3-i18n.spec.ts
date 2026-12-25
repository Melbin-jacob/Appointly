import { AVAILABLE_LOCALES, dirFor, getCopy } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { type Browser, expect, type Page, test } from '@playwright/test';

import { expectAccessible } from './a11y';
import { admin, shopWithTeam } from './book-helpers';
import { emailText, linkFromEmail, uniqueEmail } from './mailpit';

/** D-19: language from the browser, a saved choice (cookie + account), and messages in each recipient's language. */
const fr = getCopy('fr');

async function frenchBrowser(browser: Browser, net: string): Promise<Page> {
  const ctx = await browser.newContext({
    locale: 'fr-CA',
    extraHTTPHeaders: { 'x-forwarded-for': `${net}.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  return ctx.newPage();
}

test('a French browser gets French pages; the picker switches language and remembers it', async ({
  browser,
}) => {
  const p = await frenchBrowser(browser, '198.51.100');
  await p.goto('/');
  await expect(p.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(p.getByRole('heading', { level: 1, name: fr.marketing.landing.heroTitle })).toBeVisible();
  await expect(
    p
      .getByRole('navigation', { name: fr.marketing.nav.label })
      .getByRole('link', { name: fr.marketing.nav.pricing }),
  ).toBeVisible();

  // Legal documents stay in English for now, and say so (marked lang="en" for screen readers).
  await p.goto('/legal/terms');
  await expect(p.getByText(fr.legal.englishOnly)).toBeVisible();
  await expect(p.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'en');

  // Choosing English reloads in English and sticks across pages.
  await p.getByLabel(fr.shell.language).selectOption('en');
  await expect(p.locator('html')).toHaveAttribute('lang', 'en');
  await p.goto('/pricing');
  await expect(p.getByRole('heading', { level: 1, name: en.marketing.pricing.title })).toBeVisible();
  expect((await p.context().cookies()).find((c) => c.name === 'locale')?.value).toBe('en');
  await expect(p.getByText(en.legal.englishOnly)).toHaveCount(0);
  await p.context().close();
});

test('a French owner signs up in French and the account keeps French on another browser', async ({
  browser,
}) => {
  const p = await frenchBrowser(browser, '203.0.113');
  const email = uniqueEmail('owner-fr');
  await p.goto('/signup');
  await expect(p.getByRole('heading', { name: fr.auth.signUpTitle })).toBeVisible();
  await p.getByLabel(fr.auth.email).fill(email);
  await p.getByLabel(fr.auth.password).fill('court');
  await p.getByRole('button', { name: fr.auth.signUpCta }).click();
  // The shared schema's message, shown in French.
  await expect(p.getByText(fr.validation.minPassword)).toBeVisible();
  await p.getByLabel(fr.auth.password).fill('correct-horse-42');
  await p.getByRole('button', { name: fr.auth.signUpCta }).click();
  await expect(p.getByRole('heading', { name: fr.auth.checkEmailTitle })).toBeVisible();

  // Supabase's own confirmation email follows the account language too.
  expect(await emailText(email, 'Confirmez votre courriel')).toBeTruthy();
  await p.goto(await linkFromEmail(email, '/auth/confirm'));
  await expect(p.getByRole('heading', { name: fr.onboarding.title })).toBeVisible();
  const { data: users } = await admin().auth.admin.listUsers({ perPage: 1000 });
  expect(users.users.find((u) => u.email === email)?.user_metadata['locale']).toBe('fr');
  await p.context().close();

  // An English browser signing in to that account switches to French.
  const ctx = await browser.newContext({
    locale: 'en-CA',
    extraHTTPHeaders: { 'x-forwarded-for': `203.0.113.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  const q = await ctx.newPage();
  await q.goto('/login');
  await expect(q.locator('html')).toHaveAttribute('lang', 'en');
  await q.getByLabel(en.auth.email).fill(email);
  await q.getByLabel(en.auth.password).fill('correct-horse-42');
  await q.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(q.getByRole('heading', { name: fr.onboarding.title })).toBeVisible();
  await expect(q.locator('html')).toHaveAttribute('lang', 'fr');
  await ctx.close();
});

test('a French visitor books in French; their emails are French, the English owner’s alert is English', async ({
  page,
  browser,
}) => {
  const shop = await shopWithTeam(page, 'Coupe Rapide');
  const v = await frenchBrowser(browser, '192.0.2');
  await v.goto(`/book/${shop.slug}`);
  await expect(v.locator('html')).toHaveAttribute('lang', 'fr');
  // Prices and times in French Canadian style: "45,00 $", "9 h 00".
  await v.getByRole('button', { name: /Fade.*30 min.*45,00\s\$/ }).click();
  await v.getByRole('button', { name: /Aisha M\./ }).click();
  await expect(v.getByRole('heading', { name: fr.book.chooseTime })).toBeVisible();
  await v.getByRole('list', { name: fr.book.day }).getByRole('button').nth(2).click();
  await v
    .getByRole('button', { name: /^\d{1,2} h \d{2}/ })
    .first()
    .click();

  const email = uniqueEmail('visiteur');
  await expect(v.getByRole('heading', { name: fr.book.details })).toBeFocused();
  await v.getByLabel(fr.book.name, { exact: true }).fill('Élise Client');
  await v.getByLabel(fr.book.email, { exact: true }).fill(email);
  await v.getByRole('button', { name: fr.book.sendCode }).click();
  await expect(v.getByRole('heading', { name: fr.book.codeTitle })).toBeVisible();
  const code = /\b(\d{6})\b/.exec(await emailText(email, 'code de réservation'))?.[1] ?? '';
  await v.getByLabel(fr.book.code).fill(code);
  await v.getByRole('button', { name: fr.book.submit }).click();
  await expect(v.getByRole('heading', { name: fr.book.doneTitle })).toBeVisible();

  const { data: customer } = await admin()
    .from('customers')
    .select('locale')
    .eq('business_id', shop.businessId)
    .eq('email', email)
    .single();
  expect(customer?.locale).toBe('fr');

  // The confirmation of the request reaches the visitor in French, dates included.
  const body = await emailText(email, 'Demande reçue');
  expect(body).toContain('Bonjour Élise Client');
  expect(body).toMatch(/\d{1,2} h \d{2}/);
  expect(body).not.toMatch(/[ap]\.m\./);

  // Aisha has no account, so the owner gets the request alert — in the owner's language (English).
  await expect
    .poll(async () => {
      const { data } = await admin()
        .from('notifications')
        .select('title')
        .eq('business_id', shop.businessId)
        .eq('kind', 'requested');
      return data?.[0]?.title;
    })
    .toBe(format(en.notify.staff.requestedTitle, {}));
  await v.context().close();
});

for (const locale of ['fr', 'ar'] as const) {
  test(`owner screens in ${locale}: translated, accessible and without horizontal scroll`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    const t = getCopy(locale);
    await shopWithTeam(page, `Salon ${locale}`);
    await page
      .context()
      .addCookies([{ name: 'locale', value: locale, url: baseURL ?? 'http://localhost:3000' }]);
    for (const [path, heading] of [
      ['/admin', t.dashboard.title],
      ['/admin/calendar', t.calendar.title],
      ['/admin/appointments', t.appointments.title],
      ['/admin/clients', t.clients.title],
      ['/admin/waitlist', t.waitlist.title],
      ['/admin/staff', t.staff.title],
      ['/admin/services', t.services.title],
      ['/admin/settings', t.settings.title],
    ] as const) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('dir', dirFor(locale));
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expectNoSidewaysScroll(page, `${path} (${locale})`);
      await expectAccessible(page, `${path} (${locale})`);
    }
  });
}

test('every offered language: landing, booking page and dashboard are translated and fit', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const shop = await shopWithTeam(page, 'Polyglot Cuts');
  for (const locale of AVAILABLE_LOCALES) {
    const t = getCopy(locale);
    await page
      .context()
      .addCookies([{ name: 'locale', value: locale, url: baseURL ?? 'http://localhost:3000' }]);
    for (const [path, heading] of [
      ['/', t.marketing.landing.heroTitle],
      [`/book/${shop.slug}`, t.book.chooseService],
      ['/admin', t.dashboard.title],
    ] as const) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.locator('html')).toHaveAttribute('dir', dirFor(locale));
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expectNoSidewaysScroll(page, `${path} (${locale})`);
      await expectAccessible(page, `${path} (${locale})`);
    }
  }
});

test('an Arabic sign-up gets the right-to-left Arabic confirmation email', async ({ browser }) => {
  const ar = getCopy('ar');
  const ctx = await browser.newContext({
    locale: 'ar',
    extraHTTPHeaders: { 'x-forwarded-for': `198.18.0.${String(1 + Math.floor(Math.random() * 254))}` },
  });
  const p = await ctx.newPage();
  const email = uniqueEmail('owner-ar');
  await p.goto('/signup');
  await expect(p.locator('html')).toHaveAttribute('dir', 'rtl');
  await p.getByLabel(ar.auth.email).fill(email);
  await p.getByLabel(ar.auth.password).fill('correct-horse-42');
  await p.getByRole('button', { name: ar.auth.signUpCta }).click();
  await expect(p.getByRole('heading', { name: ar.auth.checkEmailTitle })).toBeVisible();
  expect(await emailText(email, 'أكّد بريدك الإلكتروني')).toContain('اضغط الزر');
  await ctx.close();
});

async function expectNoSidewaysScroll(page: Page, what: string): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect.soft(overflow, `${what} scrolls sideways`).toBeLessThanOrEqual(0);
}
