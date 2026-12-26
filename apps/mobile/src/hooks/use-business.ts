import { type Appointment, appointmentChangeKeys, queryKeys } from '@appointly/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useMe, useMembership } from '@/hooks/use-me';
import { api } from '@/lib/api';

/** The active business for owner/staff screens (only rendered once `/` routed here with a membership). */
export function useActiveBusiness() {
  const me = useMe();
  const membership = useMembership();
  return {
    businessId: membership?.businessId ?? '',
    staffId: membership?.staffId ?? null,
    timezone: me.data?.activeBusiness?.timezone ?? 'UTC',
  };
}

export interface Lookups {
  serviceName: (id: string) => string | undefined;
  staff: (id: string) => { name: string; color: string | null; hasLogin: boolean } | undefined;
}

/** Services and team of the business as id → name lookups for rows (same queries as the web). */
export function useBusinessLookups(businessId: string): Lookups {
  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  return useMemo(() => {
    const svc = new Map((services.data?.items ?? []).map((s) => [s.id, s.name]));
    const st = new Map(
      (staff.data?.items ?? []).map((s) => [
        s.id,
        { name: s.displayName, color: s.color, hasLogin: s.hasLogin },
      ]),
    );
    return { serviceName: (id) => svc.get(id), staff: (id) => st.get(id) };
  }, [services.data, staff.data]);
}

/**
 * Booking decisions (web parity with `useAppointmentActions`). Not optimistic: the server may refuse (e.g. a
 * lapsed hold), so nothing to roll back; on success every booking, client and analytics query is refetched.
 */
export function useDecide(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, accepted }: { id: string; accepted: boolean }) =>
      api.call('appointments.decide', { params: { id }, body: { accepted }, businessId }),
    onSuccess: async (_r: { appointment: Appointment }) => {
      await Promise.all(
        appointmentChangeKeys(businessId).map((queryKey) => qc.invalidateQueries({ queryKey })),
      );
    },
  });
}
