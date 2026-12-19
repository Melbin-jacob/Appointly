/** TanStack Query keys — the only place keys are built (CLAUDE.md "State"). */
export const queryKeys = {
  me: () => ['me'] as const,
  business: (businessId: string) => ['business', businessId] as const,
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
  analytics: (businessId: string, from: string, to: string) =>
    ['business', businessId, 'analytics', { from, to }] as const,
  /** Prefix of every analytics range, for invalidation after a booking changes. */
  analyticsAll: (businessId: string) => ['business', businessId, 'analytics'] as const,
} as const;
