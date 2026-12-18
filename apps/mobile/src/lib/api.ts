import { createApiClient } from '@appointly/shared';

import { env } from './env';
import { supabase } from './supabase';

/** Mobile API client: bearer token from the current Supabase session. */
export const api = createApiClient({
  baseUrl: env.EXPO_PUBLIC_API_BASE_URL,
  getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
});
