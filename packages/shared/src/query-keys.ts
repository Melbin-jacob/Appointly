/** TanStack Query keys — the only place keys are built (CLAUDE.md "State"). */
export const queryKeys = {
  me: () => ['me'] as const,
  /** Join screen invite lookup (public, before the joiner belongs to the business). */
  inviteLookup: (token: string) => ['invite', token] as const,
  /** Public booking page (anonymous; keyed by slug, outside any business membership). */
  publicBusiness: (slug: string) => ['public', slug] as const,
  /** Owner waitlist (`view` = open | closed). */
  waitlist: (businessId: string, view?: string) =>
    view
      ? (['business', businessId, 'waitlist', view] as const)
      : (['business', businessId, 'waitlist'] as const),
  publicAvailability: (slug: string, q: Record<string, unknown>) =>
    ['public', slug, 'availability', q] as const,
  /** Manage page: one booking, read with its manage token. */
  publicBooking: (id: string) => ['public-booking', id] as const,
  business: (businessId: string) => ['business', businessId] as const,
  /** The caller's in-app notifications. */
  notifications: (businessId: string) => ['business', businessId, 'notifications'] as const,
  /** Prefix of every booking-derived query (lists, calendar, free times, staff portal lists). */
  appointmentsAll: (businessId: string) => ['business', businessId, 'appointments'] as const,
  /** Prefix of client lists and details (reliability counters change with show-up answers). */
  clientsAll: (businessId: string) => ['business', businessId, 'clients'] as const,
  appointments: (businessId: string, filters?: Record<string, unknown>) =>
    ['business', businessId, 'appointments', filters ?? {}] as const,
  /** Free times for the booking form; under `appointments`, so booking changes refresh them. */
  freeTimes: (businessId: string, q: Record<string, unknown>) =>
    ['business', businessId, 'appointments', { freeTimes: q }] as const,
  /** Calendar week / month; under `appointments`, so booking changes refresh them. */
  calendarWeek: (businessId: string, weekStart: string) =>
    ['business', businessId, 'appointments', { calendarWeek: weekStart }] as const,
  calendarMonth: (businessId: string, month: string) =>
    ['business', businessId, 'appointments', { calendarMonth: month }] as const,
  clients: (businessId: string, filters?: Record<string, unknown>) =>
    ['business', businessId, 'clients', filters ?? {}] as const,
  client: (businessId: string, id: string) => ['business', businessId, 'clients', { id }] as const,
  staff: (businessId: string) => ['business', businessId, 'staff'] as const,
  services: (businessId: string) => ['business', businessId, 'services'] as const,
  businessHours: (businessId: string) => ['business', businessId, 'hours'] as const,
  specialDays: (businessId: string) => ['business', businessId, 'special-days'] as const,
  cancellationPolicy: (businessId: string) => ['business', businessId, 'cancellation-policy'] as const,
  invites: (businessId: string) => ['business', businessId, 'invites'] as const,
  // Staff portal (the caller's own data). Booking-derived lists sit under `appointments` so any booking
  // change refreshes them; profile/hours/time off sit under `staff`.
  pendingMine: (businessId: string) =>
    ['business', businessId, 'appointments', { pendingMine: true }] as const,
  showUpDue: (businessId: string) => ['business', businessId, 'appointments', { showUpDue: true }] as const,
  myBookings: (businessId: string, list: 'upcoming' | 'updates') =>
    ['business', businessId, 'appointments', { mine: list }] as const,
  staffMe: (businessId: string) => ['business', businessId, 'staff', 'me'] as const,
  staffMeHours: (businessId: string) => ['business', businessId, 'staff', 'me', 'hours'] as const,
  staffMeTimeOff: (businessId: string) => ['business', businessId, 'staff', 'me', 'time-off'] as const,
  /** Owner's staff-portal preview: sample data only, never mixed with real caches. */
  portalPreview: (businessId: string, part: string) => ['portal-preview', businessId, part] as const,
  analytics: (businessId: string, from: string, to: string) =>
    ['business', businessId, 'analytics', { from, to }] as const,
  /** Prefix of every analytics range, for invalidation after a booking changes. */
  analyticsAll: (businessId: string) => ['business', businessId, 'analytics'] as const,
} as const;
