import { mobileEnvSchema, parseEnv } from '@appointly/shared/env';

/**
 * EXPO_PUBLIC_* values are inlined at build time and therefore PUBLIC — never put secrets here.
 * Each var is read with a literal property access so Expo can inline it.
 */
export const env = parseEnv(mobileEnvSchema, {
  EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  EXPO_PUBLIC_APP_URL: process.env.EXPO_PUBLIC_APP_URL,
  EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
});
