import { en } from '@appointly/shared/copy';
import { expect, type Page, test } from '@playwright/test';

/** Phase 3: admin shell — sidebar / drawer, theme toggle, RTL mirroring, no horizontal scroll at 400 px. */
async function signInAsOwner(page: Page) {
  await page.goto('/login?next=/admin');
  await page.getByLabel(en.auth.email).fill('mike@example.com');
  await page.getByLabel(en.auth.password).fill('demo-pass-2026');
  await page.getByRole('button', { name: en.auth.signInCta }).click();
  await expect(page).toHaveURL(/\/admin/);
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) <= 680;

test('the shell shows navigation, the business and no horizontal scroll', async ({ page }) => {
  await signInAsOwner(page);
  await expect(page.getByText("Mike's Luxury")).toBeVisible();
  if (isMobile(page)) {
    await expect(page.getByRole('navigation', { name: en.shell.mainNav })).toBeHidden();
    await page.getByRole('button', { name: en.shell.openMenu }).click();
  }
  const nav = page.getByRole('navigation', { name: en.shell.mainNav });
  await expect(nav.getByRole('link', { name: en.shell.nav.dashboard })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('the theme choice applies at once and survives a reload', async ({ page }) => {
  await signInAsOwner(page);
  const openMenu = async () => {
    if (isMobile(page)) await page.getByRole('button', { name: en.shell.openMenu }).click();
  };
  const html = page.locator('html');
  // Sidebar and drawer each have a toggle; use the one on screen, clicking the label as a user would.
  const theme = page.getByRole('group', { name: en.shell.theme.label }).filter({ visible: true });
  await openMenu();
  await theme.getByText(en.shell.theme.dark, { exact: true }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  const paper = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--paper'),
  );
  expect(paper.trim()).toBe('#16161e');

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await openMenu();
  await expect(theme.getByRole('radio', { name: en.shell.theme.dark })).toBeChecked();
  await theme.getByText(en.shell.theme.system, { exact: true }).click();
  await expect(html).not.toHaveAttribute('data-theme', /.*/);
});

test.describe('mobile drawer', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 680, 'drawer is ≤ 680 px only');

  test('opens as a modal, closes on Esc and returns focus to the menu button', async ({ page }) => {
    await signInAsOwner(page);
    const menu = page.getByRole('button', { name: en.shell.openMenu });
    await menu.click();
    const drawer = page.getByRole('dialog', { name: en.shell.mainNav });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('button', { name: en.shell.closeMenu })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();

    // Following a link closes it.
    await menu.click();
    await drawer.getByRole('link', { name: en.shell.nav.dashboard }).click();
    await expect(drawer).toBeHidden();
  });

  test('slides from the inline-start edge, mirrored under dir="rtl"', async ({ page }) => {
    await signInAsOwner(page);
    const drawer = page.getByRole('dialog', { name: en.shell.mainNav });
    const width = page.viewportSize()?.width ?? 0;

    await page.getByRole('button', { name: en.shell.openMenu }).click();
    await expect(drawer).toBeVisible();
    await expect.poll(async () => (await drawer.boundingBox())?.x).toBe(0);
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
      document.documentElement.setAttribute('dir', 'rtl');
    });
    await page.getByRole('button', { name: en.shell.openMenu }).click();
    await expect
      .poll(async () => {
        const box = await drawer.boundingBox();
        return box ? Math.round(box.x + box.width) : -1;
      })
      .toBe(width);
  });
});
