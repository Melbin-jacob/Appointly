import { describe, expect, it } from 'vitest';

import { assertNoSecretsInPublicEnv, EnvError, parseEnv, serverEnvSchema, webPublicEnvSchema } from './env';

const web = {
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
};

describe('env', () => {
  it('parses a valid web env and treats empty optionals as unset', () => {
    const env = parseEnv(webPublicEnvSchema, { ...web, NEXT_PUBLIC_SENTRY_DSN: '' });
    expect(env.NEXT_PUBLIC_SENTRY_DSN).toBeUndefined();
  });

  it('reports names, never values', () => {
    try {
      parseEnv(serverEnvSchema, { ...web, NEXT_PUBLIC_APP_URL: 'not-a-url', TRIAL_DAYS: 'abc' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      const msg = (e as Error).message;
      expect(msg).toContain('NEXT_PUBLIC_APP_URL');
      expect(msg).toContain('TRIAL_DAYS');
      expect(msg).not.toContain('abc');
      expect(msg).not.toContain('not-a-url');
    }
  });

  it('defaults TRIAL_DAYS to 14 and parses admin emails', () => {
    const env = parseEnv(serverEnvSchema, {
      ...web,
      SUPABASE_SECRET_KEY: 'sb_secret_x',
      PLATFORM_ADMIN_EMAILS: ' A@x.com, b@y.com ,',
    });
    expect(env.TRIAL_DAYS).toBe(14);
    expect(env.PLATFORM_ADMIN_EMAILS).toEqual(['a@x.com', 'b@y.com']);
  });

  it('rejects secret values in public variables', () => {
    expect(() => {
      assertNoSecretsInPublicEnv({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_oops' });
    }).toThrow(EnvError);
    expect(() => {
      assertNoSecretsInPublicEnv({ SUPABASE_SECRET_KEY: 'sb_secret_ok' });
    }).not.toThrow();
  });
});
