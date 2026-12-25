import { execSync } from 'node:child_process';

import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the local Supabase stack (`pnpm supabase start`). Public config comes from `supabase status`,
 * so nothing is hard-coded and no secret is needed: the web app runs with the publishable key only.
 */
function supabaseEnv(): Record<string, string> {
  const raw = execSync('pnpm exec supabase status -o json', { cwd: '../..', encoding: 'utf8' });
  const s = JSON.parse(raw.slice(raw.indexOf('{'))) as Record<string, string | undefined>;
  if (!s.API_URL || !s.PUBLISHABLE_KEY || !s.SECRET_KEY)
    throw new Error('Supabase is not running — run `pnpm supabase start`');
  return {
    NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    NEXT_PUBLIC_SUPABASE_URL: s.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: s.PUBLISHABLE_KEY,
    // The local stack's well-known dev key (printed by `supabase status`), for public booking writes + cron.
    SUPABASE_SECRET_KEY: s.SECRET_KEY,
    // Fixed test-only values: the server and the smoke test must agree on them across Playwright workers.
    INVITE_TOKEN_PEPPER: 'e2e-only-token-pepper-not-for-any-deployment',
    CRON_SECRET: 'e2e-only-cron-secret-not-for-any-deployment',
    // Emails (sign-up links, booking codes, notifications) land in the stack's Mailpit.
    MAILPIT_URL: s.MAILPIT_URL ?? 'http://127.0.0.1:54324',
  };
}

const env = supabaseEnv();
// The specs read these (Mailpit, direct admin access to simulate time, cron calls).
Object.assign(process.env, env);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    // Must match the stack's auth site_url: confirmation links point at http://localhost:3000.
    baseURL: 'http://localhost:3000',
    trace: 'off',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /lighthouse\// },
    {
      name: 'mobile-400',
      use: { ...devices['Desktop Chrome'], viewport: { width: 400, height: 860 } },
      testIgnore: /lighthouse\//,
    },
    // Phase 3 gate: Lighthouse on /book, after the e2e projects so nothing competes for the CPU.
    // Alone: `pnpm exec playwright test --project=lighthouse --no-deps`.
    {
      name: 'lighthouse',
      testDir: './e2e/lighthouse',
      testMatch: /\.lh\.spec\.ts$/,
      dependencies: ['desktop', 'mobile-400'],
    },
  ],
  webServer: {
    command: 'node scripts/widget.mjs && pnpm exec next build && pnpm exec next start -p 3000',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: { ...env, NEXT_TELEMETRY_DISABLED: '1' },
  },
});
