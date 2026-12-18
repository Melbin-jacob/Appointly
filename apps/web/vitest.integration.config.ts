import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * Route handlers against the local Supabase stack (real Auth tokens, PostgREST and RLS).
 * Needs `pnpm supabase start`; run with `pnpm --filter web test:int`.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'server-only': fileURLToPath(new URL('./src/test/server-only-stub.ts', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['./src/test/integration/global-setup.ts'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
