import 'server-only';

import type { Database } from '@appointly/db';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import { serverEnv } from './env';

export type Db = SupabaseClient<Database>;

/** Cookie-session client for Server Components, Server Actions and Route Handlers (web). */
export async function createCookieClient(): Promise<Db> {
  const env = serverEnv();
  const store = await cookies();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (toSet) => {
          try {
            for (const { name, value, options } of toSet) store.set(name, value, options);
          } catch {
            // Called from a Server Component: cookies are read-only there; proxy.ts refreshes the session.
          }
        },
      },
    },
  );
}

/** Bearer-token client (mobile / API callers). Every query runs as that user, so RLS applies. */
export function createBearerClient(accessToken: string): Db {
  const env = serverEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Secret-key client: bypasses RLS. Only for webhooks, cron and invite acceptance (CLAUDE.md).
 * Never import from client components (`server-only` enforces this at build time).
 */
export function createAdminClient(): Db {
  const env = serverEnv();
  if (!env.SUPABASE_SECRET_KEY) throw new Error('SUPABASE_SECRET_KEY is not configured');
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
