import { chromium, expect, test } from '@playwright/test';
import lighthouse, { desktopConfig } from 'lighthouse';

/**
 * Phase 3 gate: Lighthouse performance and accessibility ≥ 90 on the public booking page (the seeded demo shop),
 * with Lighthouse's mobile preset (throttled CPU + slow 4G) and its desktop preset. Runs as its own Playwright
 * project after the e2e projects (no other tests competing for the CPU) against the same production build.
 */
const MIN = 90;
const PORT = 9333;
const URL = 'http://localhost:3000/book/mikes-luxury';

test.describe.configure({ mode: 'serial', timeout: 180_000 });

for (const preset of ['mobile', 'desktop'] as const) {
  test(`/book scores ≥ ${String(MIN)} for performance and accessibility (${preset})`, async () => {
    const browser = await chromium.launch({
      args: [`--remote-debugging-port=${String(PORT)}`],
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
        : {}),
    });
    try {
      // Warm the server's caches once so the measured load is a normal visit, not a cold compile.
      const warm = await browser.newPage();
      await warm.goto(URL);
      await warm.close();

      const result = await lighthouse(
        URL,
        { port: PORT, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility'] },
        preset === 'desktop' ? desktopConfig : undefined,
      );
      const categories = result?.lhr.categories;
      const score = (id: 'performance' | 'accessibility') => Math.round((categories?.[id]?.score ?? 0) * 100);
      const failed = Object.values(result?.lhr.audits ?? {})
        .filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode === 'numeric')
        .map((a) => `${a.id}: ${a.displayValue ?? ''}`);
      test.info().annotations.push({
        type: 'lighthouse',
        description: `${preset}: performance ${String(score('performance'))}, accessibility ${String(
          score('accessibility'),
        )}${failed.length ? ` (below 90: ${failed.join(', ')})` : ''}`,
      });
      // The scores in the CI log, whether or not they pass.
      console.warn(test.info().annotations.at(-1)?.description);
      expect.soft(score('accessibility'), 'accessibility').toBeGreaterThanOrEqual(MIN);
      expect.soft(score('performance'), 'performance').toBeGreaterThanOrEqual(MIN);
    } finally {
      await browser.close();
    }
  });
}
