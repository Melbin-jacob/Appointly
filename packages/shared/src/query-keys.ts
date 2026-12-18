/** TanStack Query keys — the only place keys are built (CLAUDE.md "State"). */
export const queryKeys = {
  me: () => ['me'] as const,
  business: (businessId: string) => ['business', businessId] as const,
  appointments: (businessId: string, filters?: Record<string, unknown>) =>
    ['business', businessId, 'appointments', filters ?? {}] as const,
  staff: (businessId: string) => ['business', businessId, 'staff'] as const,
  services: (businessId: string) => ['business', businessId, 'services'] as const,
  businessHours: (businessId: string) => ['business', businessId, 'hours'] as const,
  invites: (businessId: string) => ['business', businessId, 'invites'] as const,
  analytics: (businessId: string, from: string, to: string) =>
    ['business', businessId, 'analytics', { from, to }] as const,
  /** Prefix of every analytics range, for invalidation after a booking changes. */
  analyticsAll: (businessId: string) => ['business', businessId, 'analytics'] as const,
} as const;
