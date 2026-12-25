import { en } from '@appointly/shared/copy';
import { expect, type Page, test } from '@playwright/test';

/**
 * Phase 3: the embeddable widget on a shop's own website. The "website" is served by Playwright from another
 * origin, so the loader, the iframe and the height messages all cross origins as they do in production.
 */
const SHOP_SITE = 'http://shop.example';
const APP = 'http://localhost:3000';
const SLUG = 'mikes-luxury';

// In tests the app runs on localhost, and Chrome's Local Network Access check blocks a public site from loading
// a loopback script. In production both are public hosts, so the check does not apply; turn it off here only.
test.use({
  launchOptions: {
    // Keep the config's browser path (test.use replaces launchOptions as a whole).
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? undefined,
    args: [
      '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights',
    ],
  },
});

async function shopSite(page: Page, scriptAttrs: string, body = '') {
  await page.route(`${SHOP_SITE}/**`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><head><title>Shop</title></head><body><h1>Our shop</h1>${body}<script src="${APP}/widget.js" ${scriptAttrs} async></script></body></html>`,
    }),
  );
  await page.goto(`${SHOP_SITE}/`);
}

test('button mode opens the booking page in a dialog and closes back to the button', async ({ page }) => {
  await shopSite(page, `data-slug="${SLUG}"`);
  const open = page.getByRole('button', { name: en.widget.open });
  await expect(open).toBeVisible();
  // The booking page is not loaded until the first open.
  await expect(page.locator('iframe')).toHaveCount(0);

  await open.click();
  const dialog = page.getByRole('dialog', { name: en.widget.frameTitle });
  await expect(dialog).toBeVisible();
  const frame = page.frameLocator('iframe[title="' + en.widget.frameTitle + '"]');
  await expect(frame.getByRole('heading', { level: 1, name: "Mike's Luxury" })).toBeVisible();
  await frame
    .getByRole('button', { name: /Haircut/ })
    .first()
    .click();
  await expect(frame.getByRole('heading', { name: en.book.chooseStaff })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  // Reopening keeps the visitor's place; the close button works too.
  await open.click();
  await expect(frame.getByRole('heading', { name: en.book.chooseStaff })).toBeVisible();
  await page.getByRole('button', { name: en.widget.close }).click();
  await expect(dialog).toBeHidden();
});

test('inline mode renders in place and grows with its content', async ({ page }) => {
  await shopSite(page, `data-slug="${SLUG}" data-mode="inline" data-target="#book"`, '<div id="book"></div>');
  const iframe = page.locator('#book iframe');
  const frame = page.frameLocator('#book iframe');
  await expect(frame.getByRole('heading', { name: en.book.chooseService })).toBeVisible();
  // Height follows the content (no inner scrollbar): taller than the 320 px start, and it grows on the next step.
  await expect.poll(async () => (await iframe.boundingBox())?.height ?? 0).toBeGreaterThan(600);
  const before = (await iframe.boundingBox())?.height ?? 0;
  await frame
    .getByRole('button', { name: /Haircut/ })
    .first()
    .click();
  await frame.getByRole('button', { name: new RegExp(en.book.anyone) }).click();
  await expect(frame.getByRole('heading', { name: en.book.chooseTime })).toBeVisible();
  await expect.poll(async () => (await iframe.boundingBox())?.height ?? 0).not.toBe(before);
  await expect(page.locator('[data-booking-widget="button"]')).toHaveCount(0);
});

test('a script tag without a slug renders nothing', async ({ page }) => {
  await shopSite(page, '');
  await expect(page.getByRole('heading', { name: 'Our shop' })).toBeVisible();
  await expect(page.locator('[data-booking-widget]')).toHaveCount(0);
});

test('only booking pages may be framed', async ({ request }) => {
  const book = await request.get(`/book/${SLUG}?embed=1`);
  expect(book.headers()['x-frame-options']).toBeUndefined();
  expect(book.headers()['content-security-policy']).toBe('frame-ancestors *');
  for (const path of ['/', '/login', '/admin', '/join/abc']) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.headers()['x-frame-options'], path).toBe('DENY');
    expect(res.headers()['content-security-policy'], path).toBe("frame-ancestors 'none'");
  }
  const js = await request.get('/widget.js');
  expect(js.ok()).toBe(true);
  expect(js.headers()['content-type']).toContain('javascript');
});
