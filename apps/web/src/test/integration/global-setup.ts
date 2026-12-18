import { execSync } from 'node:child_process';

import type { TestProject } from 'vitest/node';

/** Read the local stack's URLs/keys once and hand them to the test workers. */
export default function setup(project: TestProject): void {
  const raw = execSync('pnpm exec supabase status -o json', { cwd: '../..', encoding: 'utf8' });
  const s = JSON.parse(raw.slice(raw.indexOf('{'))) as Record<string, string | undefined>;
  if (!s.API_URL || !s.PUBLISHABLE_KEY || !s.SECRET_KEY) {
    throw new Error('Supabase is not running — run `pnpm supabase start`');
  }
  project.provide('supabase', { url: s.API_URL, publishableKey: s.PUBLISHABLE_KEY, secretKey: s.SECRET_KEY });
}

declare module 'vitest' {
  export interface ProvidedContext {
    supabase: { url: string; publishableKey: string; secretKey: string };
  }
}
