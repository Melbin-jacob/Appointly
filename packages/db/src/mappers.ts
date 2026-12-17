import {
  type Business,
  memberRoleSchema,
  type Membership,
  subscriptionStatusSchema,
} from '@appointly/shared';

import type { Database } from './database.types';

export type BusinessRow = Database['public']['Tables']['businesses']['Row'];
export type MembershipRow = Database['public']['Functions']['my_memberships']['Returns'][number];

/** DB row → API DTO. The only place snake_case becomes camelCase (CLAUDE.md). */
export function toBusiness(row: BusinessRow): Business {
  return {
    id: row.id,
    name: row.name,
    username: row.slug,
    slug: row.slug,
    address: row.address,
    phone: row.phone,
    email: row.email,
    timezone: row.timezone,
    slotMinutes: row.slot_minutes,
    subscriptionStatus: subscriptionStatusSchema.parse(row.subscription_status),
    trialEndsAt: row.trial_ends_at,
    createdAt: row.created_at,
  };
}

export function toMembership(row: MembershipRow): Membership {
  return {
    businessId: row.business_id,
    businessName: row.business_name,
    slug: row.slug,
    role: memberRoleSchema.parse(row.role),
    staffId: row.staff_id,
  };
}
