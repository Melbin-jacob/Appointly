'use client';

import type { Database } from '@appointly/db';
import { createBrowserClient } from '@supabase/ssr';

import { publicEnv } from './public-env';

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Singleton browser client (cookie session shared with the server via @supabase/ssr). */
export function supabaseBrowser() {
  client ??= createBrowserClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  return client;
}
