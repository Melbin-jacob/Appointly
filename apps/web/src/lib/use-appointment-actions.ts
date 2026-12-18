'use client';

import { type Appointment, queryKeys } from '@appointly/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api } from './api-client';

/**
 * Decision / cancel / show-up mutations for one booking. Not optimistic (the server can refuse with
 * CONFLICT, e.g. a lapsed hold), so there is nothing to roll back; on success every appointment list and
 * analytics range of the business is refetched and `onDone` gets the updated booking.
 */
export function useAppointmentActions(businessId: string, onDone?: (appt: Appointment) => void) {
  const qc = useQueryClient();
  const settle = async ({ appointment }: { appointment: Appointment }) => {
    onDone?.(appointment);
    await Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.appointments(businessId) }),
      qc.invalidateQueries({ queryKey: queryKeys.analyticsAll(businessId) }),
    ]);
  };

  const decide = useMutation({
    mutationFn: ({ id, accepted, note }: { id: string; accepted: boolean; note?: string }) =>
      api.call('appointments.decide', {
        params: { id },
        body: { accepted, ...(note?.trim() ? { note: note.trim() } : {}) },
        businessId,
      }),
    onSuccess: settle,
  });
  const cancel = useMutation({
    mutationFn: ({ id, reason, lateCancel }: { id: string; reason?: string; lateCancel: boolean }) =>
      api.call('appointments.cancel', {
        params: { id },
        body: { lateCancel, ...(reason?.trim() ? { reason: reason.trim() } : {}) },
        businessId,
      }),
    onSuccess: settle,
  });
  const showUp = useMutation({
    mutationFn: ({ id, showed }: { id: string; showed: boolean }) =>
      api.call('appointments.showUp', { params: { id }, body: { showed }, businessId }),
    onSuccess: settle,
  });
  return { decide, cancel, showUp };
}
