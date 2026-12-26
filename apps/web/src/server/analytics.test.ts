import { afterEach, describe, expect, it, vi } from 'vitest';

let env: Record<string, string | undefined> = {};
const claimed = new Set<string>();
vi.mock('./env', () => ({ serverEnv: () => env }));
vi.mock('./supabase', () => ({ createAdminClient: () => ({}) }));
vi.mock('./notify', () => ({
  claim: (_db: unknown, key: string) => {
    const fresh = !claimed.has(key);
    claimed.add(key);
    return Promise.resolve(fresh);
  },
}));

const { capture } = await import('./analytics');

function stubFetch() {
  const f = vi.fn((_url: URL | string, _init?: RequestInit) => Promise.resolve(new Response('{}')));
  vi.stubGlobal('fetch', f);
  return f;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('analytics capture', () => {
  it('sends nothing without a PostHog key', async () => {
    env = {};
    const f = stubFetch();
    await capture('signup', 'biz-1');
    expect(f).not.toHaveBeenCalled();
  });

  it('sends a business-keyed event with no person profile; first_* only once per business', async () => {
    env = { NEXT_PUBLIC_POSTHOG_KEY: 'phc_test', NEXT_PUBLIC_POSTHOG_HOST: 'https://eu.i.posthog.com' };
    const f = stubFetch();
    await capture('first_booking', 'biz-2', { source: 'online' });
    await capture('first_booking', 'biz-2', { source: 'shop' });
    await capture('no_show_marked', 'biz-2');
    await capture('no_show_marked', 'biz-2');
    expect(f).toHaveBeenCalledTimes(3);
    const [url, init] = f.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://eu.i.posthog.com/i/v0/e/');
    expect(JSON.parse(init?.body as string)).toEqual({
      api_key: 'phc_test',
      event: 'first_booking',
      distinct_id: 'biz-2',
      properties: { source: 'online', business_id: 'biz-2', $process_person_profile: false },
    });
  });
});
