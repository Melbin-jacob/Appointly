import { vi } from 'vitest';

export interface FakeDbOptions {
  claims?: Record<string, unknown> | null;
  emailConfirmedAt?: string | null;
  rpc?: Record<string, { data: unknown; error: unknown }>;
  businessRow?: unknown;
}

/** Minimal stand-in for the Supabase client surface our handlers use. */
export function fakeDb(o: FakeDbOptions = {}) {
  const rpc = vi.fn((name: string) =>
    Promise.resolve(o.rpc?.[name] ?? { data: null, error: { code: 'XX000', message: 'no stub' } }),
  );
  const single = vi.fn(() =>
    Promise.resolve({
      data: o.businessRow ?? null,
      error: o.businessRow ? null : { code: 'PGRST116', message: 'none' },
    }),
  );
  const eq = vi.fn(() => ({ single }));
  const select = vi.fn(() => ({ eq }));
  return {
    auth: {
      getClaims: vi.fn(() =>
        Promise.resolve(
          o.claims
            ? { data: { claims: o.claims }, error: null }
            : { data: null, error: new Error('no session') },
        ),
      ),
      getUser: vi.fn(() =>
        Promise.resolve({ data: { user: { email_confirmed_at: o.emailConfirmedAt ?? null } }, error: null }),
      ),
    },
    rpc,
    from: vi.fn(() => ({ select })),
  };
}

export const USER_ID = '0c2a4f3e-8a7b-4c1d-9e2f-1a2b3c4d5e6f';
export const BIZ_ID = '6f1c1b8e-4b4a-4d8e-9a43-0b6f3d0a2b11';
export const authedClaims = { sub: USER_ID, role: 'authenticated', email: 'Mike@Test.dev' };

export const businessRow = {
  id: BIZ_ID,
  owner_id: USER_ID,
  name: "Mike's Luxury",
  slug: 'mikes-luxury',
  address: '1 King St W',
  phone: null,
  email: 'mike@test.dev',
  logo_url: null,
  description: null,
  google_maps_link: null,
  show_pricing_tab: false,
  pricing_info: null,
  timezone: 'America/Toronto',
  slot_minutes: 30,
  currency: 'CAD',
  avg_rating: 0,
  total_reviews: 0,
  is_active: true,
  stripe_customer_id: null,
  subscription_status: 'trialing',
  trial_ends_at: '2027-01-01T00:00:00Z',
  sms_enabled: false,
  sms_enabled_at: null,
  sms_enabled_by: null,
  created_at: '2026-12-17T00:00:00Z',
  updated_at: '2026-12-17T00:00:00Z',
};
