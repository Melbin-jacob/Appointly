import {
  type AnalyticsSummary,
  type Appointment,
  APPOINTMENT_STATUSES,
  appointmentStatusSchema,
  type BookingSummary,
  type Business,
  type BusinessDayHours,
  type BusinessProfile,
  type CalendarResponse,
  type CancellationPolicy,
  type ClientListItem,
  type ClientNote,
  type CustomerInput,
  type Invite,
  memberRoleSchema,
  type Membership,
  type Notification,
  type PublicBusiness,
  type Reliability,
  reliabilityBadge,
  type Service,
  type SpecialDay,
  type Staff,
  type StaffDayHours,
  subscriptionStatusSchema,
  type TimeOff,
  type UpdateBusinessInput,
  type UpdateMyStaffInput,
  type UpdateStaffInput,
  type WaitlistEntry,
  waitlistStatusSchema,
} from '@appointly/shared';
import { z } from 'zod';

import type { Database } from './database.types';

/**
 * The only place snake_case DB rows become camelCase API DTOs and back (CLAUDE.md "Naming").
 * Enum-like text columns are parsed, so an unexpected DB value fails loudly instead of leaking to clients.
 */

type Tables = Database['public']['Tables'];
export type Row<T extends keyof Tables> = Tables[T]['Row'];
export type Update<T extends keyof Tables> = Tables[T]['Update'];

export type BusinessRow = Row<'businesses'>;
export type MembershipRow = Database['public']['Functions']['my_memberships']['Returns'][number];

const staffModeSchema = z.enum(['any', 'selected']);
const sourceSchema = z.enum(['public', 'admin', 'staff']);
const inviteStatusSchema = z.enum(['pending', 'accepted', 'revoked', 'expired']);
const feeTypeSchema = z.enum(['none', 'fixed', 'percentage']);
const depositTypeSchema = z.enum(['fixed', 'percentage']);

/** Drop keys whose value is `undefined` so PATCH only touches fields the caller sent. */
function defined<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

// ── Business ───────────────────────────────────────────────────────────────────────────────────────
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

export function toBusinessProfile(row: BusinessRow): BusinessProfile {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    address: row.address,
    phone: row.phone,
    email: row.email,
    logoUrl: row.logo_url,
    description: row.description,
    googleMapsLink: row.google_maps_link,
    showPricingTab: row.show_pricing_tab,
    pricingInfo: row.pricing_info,
    timezone: row.timezone,
    slotMinutes: row.slot_minutes,
    currency: row.currency,
    rating: { average: row.avg_rating, count: row.total_reviews },
    subscriptionStatus: subscriptionStatusSchema.parse(row.subscription_status),
    trialEndsAt: row.trial_ends_at,
    smsEnabled: row.sms_enabled,
  };
}

/** Owner-editable columns only (matches the column grants in the baseline migration). */
export function fromUpdateBusiness(input: UpdateBusinessInput): Update<'businesses'> {
  return defined({
    name: input.name,
    address: input.address,
    phone: input.phone,
    description: input.description,
    google_maps_link: input.googleMapsLink,
    logo_url: input.logoUrl,
    show_pricing_tab: input.showPricingTab,
    pricing_info: input.pricingInfo,
    timezone: input.timezone,
  });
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

// ── Hours, special days, policy ────────────────────────────────────────────────────────────────────
export function toBusinessDayHours(row: Row<'business_hours'>): BusinessDayHours {
  return { weekday: row.weekday, isOpen: row.is_open, openMin: row.open_min, closeMin: row.close_min };
}
export function fromBusinessDayHours(businessId: string, d: BusinessDayHours): Row<'business_hours'> {
  return {
    business_id: businessId,
    weekday: d.weekday,
    is_open: d.isOpen,
    open_min: d.openMin,
    close_min: d.closeMin,
  };
}

export function toSpecialDay(row: Row<'special_days'>): SpecialDay {
  return {
    day: row.day,
    isClosed: row.is_closed,
    openMin: row.open_min,
    closeMin: row.close_min,
    note: row.note,
  };
}
export function fromSpecialDay(businessId: string, d: SpecialDay): Row<'special_days'> {
  return {
    business_id: businessId,
    day: d.day,
    is_closed: d.isClosed,
    open_min: d.isClosed ? null : d.openMin,
    close_min: d.isClosed ? null : d.closeMin,
    note: d.note,
  };
}

export function toCancellationPolicy(row: Row<'cancellation_policies'>): CancellationPolicy {
  return {
    hoursNotice: row.hours_notice,
    feeType: feeTypeSchema.parse(row.fee_type),
    feeAmount: row.fee_amount,
    depositRequired: row.deposit_required,
    depositAmount: row.deposit_amount,
    depositType: depositTypeSchema.parse(row.deposit_type),
    policyText: row.policy_text,
  };
}
export function fromCancellationPolicy(
  businessId: string,
  p: CancellationPolicy,
): Update<'cancellation_policies'> {
  return {
    business_id: businessId,
    hours_notice: p.hoursNotice,
    fee_type: p.feeType,
    fee_amount: p.feeType === 'none' ? null : p.feeAmount,
    deposit_required: p.depositRequired,
    deposit_amount: p.depositRequired ? p.depositAmount : null,
    deposit_type: p.depositType,
    policy_text: p.policyText,
  };
}

// ── Services ───────────────────────────────────────────────────────────────────────────────────────
export function toService(row: Row<'services'>, staffIds: readonly string[]): Service {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    durationMins: row.duration_mins,
    bufferMins: row.buffer_mins,
    price: row.price,
    currency: row.currency,
    category: row.category,
    icon: row.icon,
    staffMode: staffModeSchema.parse(row.staff_mode),
    staffIds: [...staffIds],
    isActive: row.is_active,
    displayOrder: row.display_order,
  };
}

/** Service input (create or patch) → row fields. `staffIds` is stored in staff_services, not here. */
export function fromServiceInput(input: Partial<Omit<Service, 'id' | 'staffIds'>>): Update<'services'> {
  return defined({
    name: input.name,
    description: input.description,
    duration_mins: input.durationMins,
    buffer_mins: input.bufferMins,
    price: input.price,
    currency: input.currency,
    category: input.category,
    icon: input.icon,
    staff_mode: input.staffMode,
    is_active: input.isActive,
    display_order: input.displayOrder,
  });
}

// ── Staff ──────────────────────────────────────────────────────────────────────────────────────────
export function toStaffDayHours(row: Row<'staff_hours'>): StaffDayHours {
  return { weekday: row.weekday, isWorking: row.is_working, startMin: row.start_min, endMin: row.end_min };
}
export function fromStaffDayHours(businessId: string, staffId: string, d: StaffDayHours): Row<'staff_hours'> {
  return {
    business_id: businessId,
    staff_id: staffId,
    weekday: d.weekday,
    is_working: d.isWorking,
    start_min: d.startMin,
    end_min: d.endMin,
  };
}

export function toStaff(
  row: Row<'staff'>,
  extra: { serviceIds: readonly string[]; hours: readonly Row<'staff_hours'>[] },
): Staff {
  return {
    id: row.id,
    displayName: row.display_name,
    role: row.role_title,
    bio: row.bio,
    photoUrl: row.photo_url,
    email: row.email,
    phone: row.phone,
    color: row.color,
    permissionLevel: row.permission_level,
    isActive: row.is_active,
    hasLogin: row.user_id !== null,
    serviceIds: [...extra.serviceIds],
    schedule: [...extra.hours].sort((a, b) => a.weekday - b.weekday).map(toStaffDayHours),
  };
}

/** Owner patch. `permission_level` is not column-granted: the route applies it through a server RPC. */
export function fromUpdateStaff(input: UpdateStaffInput | UpdateMyStaffInput): Update<'staff'> {
  return defined({
    display_name: input.displayName,
    role_title: input.role,
    bio: input.bio,
    photo_url: input.photoUrl,
    email: input.email,
    phone: input.phone,
    color: 'color' in input ? input.color : undefined,
  });
}

export function toTimeOff(row: Row<'staff_time_off'>): TimeOff {
  return { id: row.id, fromDay: row.from_day, toDay: row.to_day, reason: row.reason };
}

export function toInvite(row: Row<'staff_invites'>): Invite {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role_title,
    status: inviteStatusSchema.parse(row.status),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

// ── Clients & appointments ─────────────────────────────────────────────────────────────────────────
export function toReliability(row: Row<'client_reliability'> | null | undefined): Reliability {
  const total = row?.total ?? 0;
  const noShows = row?.no_shows ?? 0;
  const lateCancels = row?.late_cancels ?? 0;
  return {
    total,
    noShows,
    lateCancels,
    noShowRate: total > 0 ? Math.round((noShows / total) * 100) : 0,
    lastVisit: row?.last_visit ?? null,
    badge: reliabilityBadge({ noShows, lateCancels }),
  };
}

export function toAppointment(
  row: Row<'appointments'>,
  customer: Pick<Row<'customers'>, 'id' | 'name' | 'phone' | 'email'>,
  reliability: Row<'client_reliability'> | null | undefined,
): Appointment {
  return {
    id: row.id,
    status: appointmentStatusSchema.parse(row.status),
    source: sourceSchema.parse(row.source),
    start: row.starts_at,
    end: row.ends_at,
    staffId: row.staff_id,
    serviceId: row.service_id,
    client: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      reliability: toReliability(reliability),
    },
    note: row.note,
    ownerNote: row.owner_note,
    holdExpiresAt: row.hold_expires_at,
    escalatedAt: row.escalated_at,
    decidedAt: row.decided_at,
    decisionNote: row.decision_note,
    showUpAt: row.show_up_at,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    lateCancel: row.late_cancel,
    createdAt: row.created_at,
  };
}

export function toClientListItem(
  customer: Pick<Row<'customers'>, 'id' | 'name' | 'phone' | 'email'>,
  extra: {
    reliability: Row<'client_reliability'> | null | undefined;
    tags: readonly string[];
    isBlocked: boolean;
  },
): ClientListItem {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    tags: [...extra.tags].sort(),
    isBlocked: extra.isBlocked,
    reliability: toReliability(extra.reliability),
  };
}

export function toClientNote(row: Row<'client_notes'>): ClientNote {
  return { id: row.id, note: row.note, createdAt: row.created_at, createdBy: row.created_by };
}

// ── Calendar & analytics ───────────────────────────────────────────────────────────────────────────
export type CalendarBooking = CalendarResponse['days'][number]['bookings'][number];

export function toCalendarBooking(
  row: Pick<Row<'appointments'>, 'id' | 'staff_id' | 'starts_at' | 'ends_at' | 'status'>,
  staff: Pick<Row<'staff'>, 'display_name' | 'color'> | undefined,
  clientName: string,
  serviceName: string,
): CalendarBooking {
  return {
    id: row.id,
    staffId: row.staff_id,
    staffName: staff?.display_name ?? '',
    color: staff?.color ?? null,
    clientName,
    serviceName,
    start: row.starts_at,
    end: row.ends_at,
    status: appointmentStatusSchema.parse(row.status),
  };
}

const analyticsRowSchema = z.object({
  from: z.string(),
  to: z.string(),
  counts: z.record(z.string(), z.number().int()),
  revenue: z.object({ amount: z.coerce.number(), currency: z.string() }),
  no_show_rate: z.number().int(),
  busiest: z.array(z.object({ weekday: z.number().int(), hour: z.number().int(), count: z.number().int() })),
  by_staff: z.array(
    z.object({ staff_id: z.string(), completed: z.number().int(), no_shows: z.number().int() }),
  ),
});

/** `analytics_summary` RPC jsonb → DTO (every status present, zero-filled). */
export function toAnalyticsSummary(json: unknown): AnalyticsSummary {
  const r = analyticsRowSchema.parse(json);
  const counts = Object.fromEntries(
    APPOINTMENT_STATUSES.map((s) => [s, r.counts[s] ?? 0]),
  ) as AnalyticsSummary['counts'];
  return {
    from: r.from,
    to: r.to,
    counts,
    revenue: { amount: r.revenue.amount, currency: r.revenue.currency },
    noShowRate: r.no_show_rate,
    busiest: r.busiest,
    byStaff: r.by_staff.map((b) => ({ staffId: b.staff_id, completed: b.completed, noShows: b.no_shows })),
  };
}

// ── Public booking page ────────────────────────────────────────────────────────────────────────────
const num = z.coerce.number();
const publicBusinessRowSchema = z.object({
  business: z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    logo_url: z.string().nullable(),
    address: z.string(),
    phone: z.string().nullable(),
    timezone: z.string(),
    slot_minutes: z.number().int(),
    description: z.string().nullable(),
    google_maps_link: z.string().nullable(),
    show_pricing_tab: z.boolean(),
    pricing_info: z.string().nullable(),
    avg_rating: num,
    total_reviews: z.number().int(),
    accepting_bookings: z.boolean(),
  }),
  services: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      duration_mins: z.number().int(),
      price: num.nullable(),
      currency: z.string(),
      category: z.string().nullable(),
      icon: z.string().nullable(),
    }),
  ),
  staff: z.array(
    z.object({
      id: z.string(),
      display_name: z.string(),
      role_title: z.string().nullable(),
      bio: z.string().nullable(),
      photo_url: z.string().nullable(),
      service_ids: z.array(z.string()),
    }),
  ),
  weekdays: z.array(
    z.object({
      weekday: z.number().int(),
      is_open: z.boolean(),
      open_min: z.number().int(),
      close_min: z.number().int(),
    }),
  ),
  special_days: z.array(
    z.object({
      day: z.string(),
      is_closed: z.boolean(),
      open_min: z.number().int().nullable(),
      close_min: z.number().int().nullable(),
      note: z.string().nullable(),
    }),
  ),
  policy: z
    .object({
      hours_notice: z.number().int(),
      fee_type: z.enum(['none', 'fixed', 'percentage']),
      fee_amount: num.nullable(),
      policy_text: z.string().nullable(),
    })
    .nullable(),
});

/** `public_business` RPC jsonb → booking-page DTO. */
export function toPublicBusiness(json: unknown): PublicBusiness {
  const r = publicBusinessRowSchema.parse(json);
  const b = r.business;
  return {
    business: {
      id: b.id,
      name: b.name,
      slug: b.slug,
      logoUrl: b.logo_url,
      address: b.address,
      phone: b.phone,
      timezone: b.timezone,
      slotMinutes: b.slot_minutes,
      description: b.description,
      googleMapsLink: b.google_maps_link,
      showPricingTab: b.show_pricing_tab,
      pricingInfo: b.pricing_info,
      rating: { average: b.avg_rating, count: b.total_reviews },
      acceptingBookings: b.accepting_bookings,
    },
    services: r.services.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      durationMins: s.duration_mins,
      price: s.price,
      currency: s.currency,
      category: s.category,
      icon: s.icon,
    })),
    staff: r.staff.map((s) => ({
      id: s.id,
      displayName: s.display_name,
      role: s.role_title,
      bio: s.bio,
      photoUrl: s.photo_url,
      serviceIds: s.service_ids,
    })),
    hours: {
      weekdays: r.weekdays.map((w) => ({
        weekday: w.weekday,
        isOpen: w.is_open,
        openMin: w.open_min,
        closeMin: w.close_min,
      })),
      specialDays: r.special_days.map((d) => ({
        day: d.day,
        isClosed: d.is_closed,
        openMin: d.open_min,
        closeMin: d.close_min,
        note: d.note,
      })),
    },
    policy: r.policy
      ? {
          hoursNotice: r.policy.hours_notice,
          feeType: r.policy.fee_type,
          feeAmount: r.policy.fee_amount,
          policyText: r.policy.policy_text,
        }
      : { hoursNotice: 24, feeType: 'none', feeAmount: null, policyText: null },
  };
}

const availabilityInputsRowSchema = z.object({
  business_id: z.string(),
  timezone: z.string(),
  slot_minutes: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)]),
  accepting_bookings: z.boolean(),
  duration_mins: z.number().int(),
  weekdays: publicBusinessRowSchema.shape.weekdays,
  special_day: publicBusinessRowSchema.shape.special_days.element.nullable(),
  staff: z.array(
    z.object({
      id: z.string(),
      week: z
        .array(
          z.object({
            weekday: z.number().int(),
            is_working: z.boolean(),
            start_min: z.number().int(),
            end_min: z.number().int(),
          }),
        )
        .nullable(),
      off: z.boolean(),
      busy: z.array(z.object({ starts_at: z.string(), ends_at: z.string() })),
    }),
  ),
});

/** Inputs for the free-time engine, gathered by `public_availability_inputs`. */
export interface AvailabilityInputs {
  businessId: string;
  timezone: string;
  slotMinutes: 15 | 30 | 45 | 60;
  acceptingBookings: boolean;
  /** Service duration + buffer. */
  durationMins: number;
  weekdays: { isOpen: boolean; openMin: number; closeMin: number }[];
  specialDay: {
    day: string;
    isClosed: boolean;
    openMin: number | null;
    closeMin: number | null;
    note: string | null;
  } | null;
  staff: {
    id: string;
    /** 7 entries ordered by weekday, or null when the staff member has no personal hours. */
    week: { isWorking: boolean; startMin: number; endMin: number }[] | null;
    off: boolean;
    busy: { start: string; end: string }[];
  }[];
}

export function toAvailabilityInputs(json: unknown): AvailabilityInputs {
  const r = availabilityInputsRowSchema.parse(json);
  return {
    businessId: r.business_id,
    timezone: r.timezone,
    slotMinutes: r.slot_minutes,
    acceptingBookings: r.accepting_bookings,
    durationMins: r.duration_mins,
    weekdays: Array.from({ length: 7 }, (_, d) => {
      const w = r.weekdays.find((x) => x.weekday === d);
      return w
        ? { isOpen: w.is_open, openMin: w.open_min, closeMin: w.close_min }
        : { isOpen: false, openMin: 0, closeMin: 0 };
    }),
    specialDay: r.special_day
      ? {
          day: r.special_day.day,
          isClosed: r.special_day.is_closed,
          openMin: r.special_day.open_min,
          closeMin: r.special_day.close_min,
          note: r.special_day.note,
        }
      : null,
    staff: r.staff.map((s) => ({
      id: s.id,
      week:
        s.week?.length === 7
          ? s.week.map((w) => ({ isWorking: w.is_working, startMin: w.start_min, endMin: w.end_min }))
          : null,
      off: s.off,
      busy: s.busy.map((b) => ({ start: b.starts_at, end: b.ends_at })),
    })),
  };
}

const bookingViewRowSchema = z.object({
  id: z.string(),
  status: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  business_name: z.string(),
  business_slug: z.string(),
  timezone: z.string(),
  service_name: z.string(),
  staff_name: z.string(),
  can_cancel: z.boolean(),
  can_review: z.boolean(),
});

/** `public_booking_view` jsonb → the manage-link summary. */
export function toBookingSummary(json: unknown): BookingSummary {
  const r = bookingViewRowSchema.parse(json);
  return {
    id: r.id,
    status: r.status,
    start: new Date(r.starts_at).toISOString(),
    end: new Date(r.ends_at).toISOString(),
    businessName: r.business_name,
    businessSlug: r.business_slug,
    timezone: r.timezone,
    serviceName: r.service_name,
    staffName: r.staff_name,
    canCancel: r.can_cancel,
    canReview: r.can_review,
  };
}

/** New client typed in by the owner → `create_appointment` p_customer. */
export function fromCustomerInput(c: CustomerInput): Pick<Row<'customers'>, 'name' | 'email' | 'phone'> {
  return { name: c.name, email: c.email ?? null, phone: c.phone ?? null };
}

/** Reschedule payload for `reschedule_appointment` (only the keys given are changed). */
export function fromAppointmentPatch(p: {
  startsAt?: string;
  endsAt?: string;
  staffId?: string;
  serviceId?: string;
  note?: string | null;
}): Update<'appointments'> {
  return defined({
    starts_at: p.startsAt,
    ends_at: p.endsAt,
    staff_id: p.staffId,
    service_id: p.serviceId,
    note: p.note,
  });
}

export function toNotification(row: Row<'notifications'>): Notification {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    appointmentId: row.appointment_id,
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}

// ── Waitlist ───────────────────────────────────────────────────────────────────────────────────────
/** A waitlist row with its customer, service and staff embedded (owner list). */
export type WaitlistRow = Pick<
  Row<'waitlist'>,
  'id' | 'status' | 'date_from' | 'date_to' | 'preferred_time' | 'created_at' | 'service_id' | 'staff_id'
> & {
  customers: Pick<Row<'customers'>, 'id' | 'name' | 'email' | 'phone'> | null;
  services: Pick<Row<'services'>, 'name'> | null;
  staff: Pick<Row<'staff'>, 'display_name'> | null;
};

export function toWaitlistEntry(row: WaitlistRow): WaitlistEntry {
  return {
    id: row.id,
    status: waitlistStatusSchema.parse(row.status),
    dateFrom: row.date_from,
    dateTo: row.date_to,
    preferredTime: row.preferred_time,
    createdAt: row.created_at,
    customer: {
      id: row.customers?.id ?? '',
      name: row.customers?.name ?? '',
      email: row.customers?.email ?? null,
      phone: row.customers?.phone ?? null,
    },
    serviceId: row.service_id,
    serviceName: row.services?.name ?? null,
    staffId: row.staff_id,
    staffName: row.staff?.display_name ?? null,
  };
}
