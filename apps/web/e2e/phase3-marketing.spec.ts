import { formatPrice, PRICING, siteValues } from '@appointly/shared';
import { en, format, plural } from '@appointly/shared/copy';
import { expect, type Page, test } from '@playwright/test';

/** Phase 3: marketing landing, pricing page and the draft legal pages (D-17). */
const site = (t: string, extra: Record<string, string | number> = {}) =>
  format(t, { ...siteValues(), ...extra });
const m = en.marketing;

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test('the landing page sells the product and leads to sign-up, pricing and the legal pages', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: m.landing.heroTitle })).toBeVisible();
  await expect(page.getByText(site(m.landing.trialNote)).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: m.landing.featuresTitle })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(
    m.landing.features.length + m.landing.steps.length,
  );
  await noSideScroll(page);

  const footer = page.getByRole('contentinfo');
  for (const doc of Object.values(en.legal.pages)) {
    await expect(footer.getByRole('link', { name: doc.title })).toBeVisible();
  }
  await expect(footer.getByRole('link', { name: siteValues().support as string })).toHaveAttribute(
    'href',
    `mailto:${String(siteValues().support)}`,
  );

  await page
    .getByRole('navigation', { name: m.nav.label })
    .getByRole('link', { name: m.nav.startTrial })
    .click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole('link', { name: en.legal.termsLink })).toHaveAttribute('href', '/legal/terms');
  await expect(page.getByRole('link', { name: en.legal.privacyLink })).toHaveAttribute(
    'href',
    '/legal/privacy',
  );
});

test('the pricing page shows the decided prices and a working calculator', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { level: 1, name: m.pricing.title })).toBeVisible();
  const cards = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2 }) });
  await expect(cards.filter({ hasText: m.pricing.businessTitle })).toContainText(
    formatPrice(PRICING.businessMonthly),
  );
  await expect(cards.filter({ hasText: m.pricing.staffTitle })).toContainText(
    formatPrice(PRICING.staffMonthly),
  );
  await expect(page.getByText(format(m.pricing.businessHint, { perDay: '$1' }))).toBeVisible();
  await expect(page.getByText(format(m.pricing.staffHint, { perDay: '$0.50' }))).toBeVisible();

  const result = (n: number) =>
    page.getByText(format(m.pricing.calculatorResult, { price: formatPrice(30 + 15 * n) }), { exact: true });
  const input = page.getByLabel(m.pricing.calculatorLabel);
  await expect(input).toHaveValue('1');
  await expect(result(1)).toBeVisible();
  await page.getByRole('button', { name: m.pricing.more }).click();
  await page.getByRole('button', { name: m.pricing.more }).click();
  await expect(result(3)).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: m.pricing.fewer }).click();
  await expect(result(0)).toBeVisible();
  await expect(page.getByRole('button', { name: m.pricing.fewer })).toBeDisabled();
  await input.fill('10');
  await expect(result(10)).toBeVisible();

  const table = page.getByRole('table', { name: m.pricing.examplesCaption });
  await expect(table.getByRole('row')).toHaveCount(PRICING.examples.length + 1);
  await expect(table.getByRole('row', { name: m.pricing.teamSoloLabel })).toContainText('$30');
  await expect(table.getByRole('row', { name: plural('en', m.pricing.teamSize, 3) })).toContainText('$75');
  await noSideScroll(page);

  await page.getByRole('link', { name: m.pricing.cancellationLink, exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: en.legal.pages.cancellation.title }),
  ).toBeVisible();
});

test('legal pages are marked as drafts, kept out of search and navigable by section', async ({ page }) => {
  for (const [id, doc] of Object.entries(en.legal.pages)) {
    await page.goto(`/legal/${id}`);
    await expect(page.getByRole('heading', { level: 1, name: doc.title })).toBeVisible();
    await expect(page.getByRole('note')).toHaveText(en.legal.draftBanner);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(
      page.getByRole('link', { name: en.legal.nav[id as keyof typeof en.legal.nav], exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('main').getByRole('heading', { level: 2 })).toHaveCount(
      doc.sections.length + 1,
    );
    await noSideScroll(page);
  }

  // The contents list jumps to its section.
  const last = en.legal.pages.privacy.sections.at(-1);
  await page.goto('/legal/privacy');
  await page.getByRole('link', { name: last?.heading ?? '' }).click();
  await expect(page).toHaveURL(new RegExp(`#${last?.id ?? ''}$`));
  await expect(page.getByRole('heading', { level: 2, name: last?.heading ?? '' })).toBeInViewport();

  const missing = await page.goto('/legal/cookies');
  expect(missing?.status()).toBe(404);
});
