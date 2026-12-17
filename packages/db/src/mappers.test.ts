import { businessSchema, membershipSchema } from '@appointly/shared';
import { describe, expect, it } from 'vitest';

import { type BusinessRow, toBusiness, toMembership } from './mappers';

const row: BusinessRow = {
  id: '6f1c1b8e-4b4a-4d8e-9a43-0b6f3d0a2b11',
  owner_id: '0c2a4f3e-8a7b-4c1d-9e2f-1a2b3c4d5e6f',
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
  stripe_customer_id: 'cus_secret',
  subscription_status: 'trialing',
  trial_ends_at: '2027-01-01T00:00:00Z',
  sms_enabled: false,
  sms_enabled_at: null,
  sms_enabled_by: null,
  created_at: '2026-12-17T00:00:00Z',
  updated_at: '2026-12-17T00:00:00Z',
};

describe('toBusiness', () => {
  it('produces a valid DTO in camelCase', () => {
    const dto = toBusiness(row);
    expect(businessSchema.parse(dto)).toEqual(dto);
    expect(dto.slotMinutes).toBe(30);
  });
  it('never exposes billing/ownership internals', () => {
    const dto = toBusiness(row) as Record<string, unknown>;
    for (const k of ['stripeCustomerId', 'stripe_customer_id', 'ownerId', 'owner_id', 'smsEnabledBy']) {
      expect(dto).not.toHaveProperty(k);
    }
  });
  it('rejects unknown subscription statuses', () => {
    expect(() => toBusiness({ ...row, subscription_status: 'free-forever' })).toThrow();
  });
});

describe('toMembership', () => {
  it('maps a staff membership', () => {
    const m = toMembership({
      business_id: row.id,
      business_name: row.name,
      slug: row.slug,
      role: 'staff',
      staff_id: '9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a',
    });
    expect(membershipSchema.parse(m).role).toBe('staff');
  });
});
