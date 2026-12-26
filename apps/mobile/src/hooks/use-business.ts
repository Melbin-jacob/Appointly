import {
  type Appointment,
  appointmentChangeKeys,
  type CreateAppointmentInput,
  queryKeys,
  type UpdateAppointmentInput,
} from '@appointly/shared';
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
    name: me.data?.activeBusiness?.name ?? '',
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

/** One booking, by id (details screen; also the target of push deep links later). */
export function useAppointment(businessId: string, id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: queryKeys.appointments(businessId, { id }),
    queryFn: ({ signal }) => api.call('appointments.get', { params: { id }, businessId, signal }),
  });
}

/**
 * Decide / cancel / show-up / create / edit for bookings (web parity with `useAppointmentActions`). Not optimistic: the server
 * may refuse (e.g. a lapsed hold), so there is nothing to roll back; on success every booking, client and
 * analytics query of the business is refetched.
 */
export function useAppointmentActions(businessId: string) {
  const qc = useQueryClient();
  const onSuccess = async (_r: { appointment: Appointment }) => {
    await Promise.all(
      appointmentChangeKeys(businessId).map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
  };
  const trimmed = (key: string, v?: string) => (v?.trim() ? { [key]: v.trim() } : {});
  const decide = useMutation({
    mutationFn: ({ id, accepted, note }: { id: string; accepted: boolean; note?: string }) =>
      api.call('appointments.decide', {
        params: { id },
        body: { accepted, ...trimmed('note', note) },
        businessId,
      }),
    onSuccess,
  });
  const cancel = useMutation({
    mutationFn: ({ id, reason, lateCancel }: { id: string; reason?: string; lateCancel: boolean }) =>
      api.call('appointments.cancel', {
        params: { id },
        body: { lateCancel, ...trimmed('reason', reason) },
        businessId,
      }),
    onSuccess,
  });
  const showUp = useMutation({
    mutationFn: ({ id, showed }: { id: string; showed: boolean }) =>
      api.call('appointments.showUp', { params: { id }, body: { showed }, businessId }),
    onSuccess,
  });
  const create = useMutation({
    mutationFn: (body: CreateAppointmentInput) => api.call('appointments.create', { body, businessId }),
    onSuccess,
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateAppointmentInput }) =>
      api.call('appointments.update', { params: { id }, body: patch, businessId }),
    onSuccess,
  });
  return { decide, cancel, showUp, create, update };
}
