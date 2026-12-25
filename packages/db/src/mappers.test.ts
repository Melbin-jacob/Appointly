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

// ── Phase 2 mappers: every DTO must satisfy the shared response schema ────────────────────────────────
import {
  appointmentSchema,
  businessProfileSchema,
  cancellationPolicySchema,
  inviteSchema,
  notificationSchema,
  serviceSchema,
  specialDaySchema,
  staffSchema,
} from '@appointly/shared';

import {
  fromCancellationPolicy,
  fromServiceInput,
  fromSpecialDay,
  fromUpdateBusiness,
  fromUpdateStaff,
  type Row,
  toAnalyticsSummary,
  toAppointment,
  toBusinessProfile,
  toCancellationPolicy,
  toInvite,
  toNotification,
  toReliability,
  toService,
  toSpecialDay,
  toStaff,
} from './mappers';

const ID = '10000000-0000-4000-8000-000000000001';
const ID2 = '10000000-0000-4000-8000-000000000002';
const TS = '2026-12-21T15:00:00+00:00';

describe('phase 2 mappers', () => {
  it('business profile exposes rating and never billing ids', () => {
    const dto = toBusinessProfile({ ...row, avg_rating: 4.7, total_reviews: 3 });
    expect(businessProfileSchema.parse(dto).rating).toEqual({ average: 4.7, count: 3 });
    expect(JSON.stringify(dto)).not.toContain('cus_secret');
    expect(dto).not.toHaveProperty('ownerId');
  });

  it('patches only carry fields the caller sent, in snake_case', () => {
    expect(fromUpdateBusiness({ name: 'New', description: null })).toEqual({
      name: 'New',
      description: null,
    });
    expect(fromUpdateStaff({ displayName: 'Devon K.' })).toEqual({ display_name: 'Devon K.' });
    expect(fromServiceInput({ durationMins: 45, price: null })).toEqual({ duration_mins: 45, price: null });
  });

  it('closed special days drop times; policy clears unused amounts', () => {
    const closed = fromSpecialDay(ID, {
      day: '2026-12-25',
      isClosed: true,
      openMin: 600,
      closeMin: 900,
      note: null,
    });
    expect([closed.open_min, closed.close_min]).toEqual([null, null]);
    const sd: Row<'special_days'> = {
      business_id: ID,
      day: '2026-12-26',
      is_closed: false,
      open_min: 720,
      close_min: 1200,
      note: 'x',
    };
    expect(specialDaySchema.parse(toSpecialDay(sd))).toEqual({
      day: '2026-12-26',
      isClosed: false,
      openMin: 720,
      closeMin: 1200,
      note: 'x',
    });

    const policyRow: Row<'cancellation_policies'> = {
      business_id: ID,
      hours_notice: 24,
      fee_type: 'none',
      fee_amount: 15,
      deposit_required: false,
      deposit_amount: 10,
      deposit_type: 'fixed',
      policy_text: null,
      updated_at: TS,
    };
    const policy = cancellationPolicySchema.parse(toCancellationPolicy(policyRow));
    expect(fromCancellationPolicy(ID, policy)).toMatchObject({ fee_amount: null, deposit_amount: null });
  });

  it('service and staff DTOs parse; staff hides the auth user id but reports hasLogin', () => {
    const svc: Row<'services'> = {
      id: ID,
      business_id: ID2,
      name: 'Cut',
      description: null,
      duration_mins: 30,
      buffer_mins: 0,
      price: 35,
      currency: 'CAD',
      category: null,
      icon: null,
      staff_mode: 'selected',
      is_active: true,
      display_order: 1,
      created_at: TS,
      updated_at: TS,
    };
    expect(serviceSchema.parse(toService(svc, [ID2])).staffIds).toEqual([ID2]);
    expect(() => toService({ ...svc, staff_mode: 'everyone' }, [])).toThrow();

    const staffRow: Row<'staff'> = {
      id: ID,
      business_id: ID2,
      user_id: ID2,
      display_name: 'Devon K.',
      role_title: 'Senior Barber',
      bio: null,
      photo_url: null,
      email: null,
      phone: null,
      color: '#B8862B',
      permission_level: 1,
      is_active: true,
      joined_at: TS,
      created_at: TS,
      updated_at: TS,
    };
    const hours = [3, 0].map((weekday) => ({
      business_id: ID2,
      staff_id: ID,
      weekday,
      is_working: true,
      start_min: 540,
      end_min: 1080,
    }));
    const dto = staffSchema.parse(toStaff(staffRow, { serviceIds: [], hours }));
    expect(dto.hasLogin).toBe(true);
    expect(dto.schedule.map((d) => d.weekday)).toEqual([0, 3]);
    expect(JSON.stringify(dto)).not.toContain(ID2);
  });

  it('appointments carry the client reliability badge', () => {
    const appt: Row<'appointments'> = {
      id: ID,
      business_id: ID2,
      customer_id: ID2,
      staff_id: ID,
      service_id: ID,
      starts_at: TS,
      ends_at: TS,
      status: 'pending',
      source: 'public',
      note: null,
      owner_note: null,
      hold_expires_at: TS,
      escalated_at: null,
      decided_by: null,
      decided_at: null,
      decision_note: null,
      price: null,
      show_up_by: null,
      show_up_at: null,
      showup_prompted_at: null,
      reminder_sent: false,
      cancelled_at: null,
      cancel_reason: null,
      late_cancel: false,
      manage_token_hash: 'a'.repeat(64),
      idempotency_key: 'k',
      created_at: TS,
      updated_at: TS,
    };
    const rel: Row<'client_reliability'> = {
      business_id: ID2,
      customer_id: ID2,
      total: 3,
      no_shows: 2,
      late_cancels: 0,
      last_visit: null,
      note: null,
    };
    const dto = appointmentSchema.parse(
      toAppointment(appt, { id: ID2, name: 'Jordan P.', phone: null, email: null }, rel),
    );
    expect(dto.client.reliability).toMatchObject({ badge: 'red', noShowRate: 67 });
    expect(JSON.stringify(dto)).not.toContain('a'.repeat(64));
    expect(toReliability(null)).toMatchObject({ total: 0, noShowRate: 0, badge: 'none' });
  });

  it('invites and notifications parse', () => {
    const inv: Row<'staff_invites'> = {
      id: ID,
      business_id: ID2,
      token_hash: 'b'.repeat(64),
      name: 'Aisha M.',
      email: 'a@example.com',
      role_title: null,
      status: 'pending',
      expires_at: TS,
      accepted_by: null,
      accepted_at: null,
      created_by: null,
      created_at: TS,
    };
    expect(JSON.stringify(inviteSchema.parse(toInvite(inv)))).not.toContain('b'.repeat(64));
    const n: Row<'notifications'> = {
      id: ID,
      business_id: ID2,
      recipient_user_id: ID2,
      appointment_id: null,
      kind: 'request',
      title: 't',
      body: 'b',
      is_read: false,
      created_at: TS,
    };
    expect(notificationSchema.parse(toNotification(n)).isRead).toBe(false);
  });

  it('analytics summary: snake jsonb → DTO with every status zero-filled', () => {
    const out = toAnalyticsSummary({
      from: '2027-01-04',
      to: '2027-01-10',
      counts: { completed: 3, no_show: 1 },
      revenue: { amount: '90.00', currency: 'CAD' },
      no_show_rate: 25,
      busiest: [{ weekday: 0, hour: 10, count: 2 }],
      by_staff: [{ staff_id: ID, completed: 3, no_shows: 1 }],
    });
    expect(out.counts).toEqual({
      pending: 0,
      accepted: 0,
      declined: 0,
      cancelled: 0,
      expired: 0,
      completed: 3,
      no_show: 1,
    });
    expect(out.revenue).toEqual({ amount: 90, currency: 'CAD' });
    expect(out.byStaff).toEqual([{ staffId: ID, completed: 3, noShows: 1 }]);
    expect(() => toAnalyticsSummary({ nope: true })).toThrow();
  });
});

describe('toWaitlistEntry', () => {
  it('maps the embedded customer, service and staff and parses as the API schema', async () => {
    const { toWaitlistEntry } = await import('./mappers');
    const { waitlistEntrySchema } = await import('@appointly/shared');
    const entry = toWaitlistEntry({
      id: '0e4c5d6a-1111-4000-8000-000000000001',
      status: 'waiting',
      date_from: '2027-03-11',
      date_to: null,
      preferred_time: 'Mornings',
      created_at: '2027-03-01T15:00:00+00:00',
      service_id: '0e4c5d6a-1111-4000-8000-000000000002',
      staff_id: null,
      customers: {
        id: '0e4c5d6a-1111-4000-8000-000000000003',
        name: 'Ana',
        email: 'ana@example.com',
        phone: null,
      },
      services: { name: 'Haircut' },
      staff: null,
    });
    expect(entry).toMatchObject({ serviceName: 'Haircut', staffName: null, customer: { name: 'Ana' } });
    expect(waitlistEntrySchema.safeParse(entry).success).toBe(true);
  });
});
