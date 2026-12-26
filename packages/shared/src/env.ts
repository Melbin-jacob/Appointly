import { z } from 'zod';

/**
 * Env validation (ENV_SETUP.md). Parse once at boot and fail fast with variable *names* only — never values.
 * Optional integrations (Sentry, PostHog, Stripe, Resend…) are optional here; the code paths that need them
 * check presence and degrade (e.g. Sentry no-op without DSN).
 */
const url = z.url();
const optionalString = z
  .string()
  .optional()
  .transform((v) => (v === '' ? undefined : v));
const optionalUrl = z
  .string()
  .optional()
  .transform((v) => (v === '' ? undefined : v))
  .pipe(z.url().optional());

export const webPublicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: url,
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
  NEXT_PUBLIC_POSTHOG_KEY: optionalString,
  NEXT_PUBLIC_POSTHOG_HOST: optionalUrl,
  /** Cloudflare Turnstile site key for the booking page; blank = no widget (the server then skips the check). */
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: optionalString,
});
export type WebPublicEnv = z.infer<typeof webPublicEnvSchema>;

const csvEmails = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  )
  .pipe(z.array(z.email()));

export const serverEnvSchema = webPublicEnvSchema.extend({
  SUPABASE_SECRET_KEY: optionalString,
  TRIAL_DAYS: z.coerce.number().int().min(0).max(90).default(14),
  CRON_SECRET: z.string().min(32).optional(),
  INVITE_TOKEN_PEPPER: z.string().min(32).optional(),
  INVITE_TTL_DAYS: z.coerce.number().int().min(1).max(60).default(14),
  SENTRY_DSN: optionalUrl,
  PLATFORM_ADMIN_EMAILS: csvEmails,
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalString,
  RESEND_API_KEY: optionalString,
  /** Local dev only: without Resend, emails go to this Mailpit (Supabase stack) instead. Ignored in production. */
  MAILPIT_URL: optionalUrl,
  EMAIL_FROM: optionalString,
  /** Expo push "enhanced security" access token (optional). */
  EXPO_ACCESS_TOKEN: optionalString,
  /** Twilio (opt-in SMS add-on). All three blank = SMS disabled platform-wide. */
  TWILIO_ACCOUNT_SID: optionalString,
  TWILIO_AUTH_TOKEN: optionalString,
  TWILIO_FROM_NUMBER: optionalString,
  /** Cloudflare Turnstile secret (public booking). Required when VERCEL_ENV=production. */
  TURNSTILE_SECRET_KEY: optionalString,
  /** Universal links (`/join/*` opens the app): both blank = the `.well-known` files answer 404. */
  APPLE_TEAM_ID: z
    .string()
    .regex(/^[A-Z0-9]{10}$/)
    .optional(),
  /** Android signing certificate SHA-256 fingerprints (Play App Signing + upload key), comma-separated. */
  ANDROID_CERT_SHA256: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().regex(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/))),
  /** Set by Vercel: production | preview | development. */
  VERCEL_ENV: z.enum(['production', 'preview', 'development']).optional(),
});
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export const mobileEnvSchema = z.object({
  EXPO_PUBLIC_API_BASE_URL: url,
  EXPO_PUBLIC_SUPABASE_URL: url,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  EXPO_PUBLIC_APP_URL: url,
  EXPO_PUBLIC_SENTRY_DSN: optionalUrl,
});
export type MobileEnv = z.infer<typeof mobileEnvSchema>;

export class EnvError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid environment variables: ${issues.join(', ')}`);
    this.name = 'EnvError';
  }
}

/** Parse `source` with `schema`; throws EnvError listing offending variable names only. */
export function parseEnv<S extends z.ZodType>(
  schema: S,
  source: Record<string, string | undefined>,
): z.infer<S> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((i) => i.path.join('.') || '(root)'))];
    throw new EnvError(names);
  }
  return result.data;
}

/** Guard against secrets leaking into client bundles: secret-looking values in public vars are rejected. */
export function assertNoSecretsInPublicEnv(source: Record<string, string | undefined>): void {
  const offenders = Object.entries(source)
    .filter(([k]) => k.startsWith('NEXT_PUBLIC_') || k.startsWith('EXPO_PUBLIC_'))
    .filter(([, v]) => typeof v === 'string' && /^(sb_secret_|sk_live_|sk_test_|whsec_|re_)/.test(v))
    .map(([k]) => k);
  if (offenders.length > 0)
    throw new EnvError(offenders.map((k) => `${k} (secret value in public variable)`));
}
