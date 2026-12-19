'use client';

import { queryKeys } from '@appointly/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { DrawerStaff } from '@/components/admin/AppointmentDrawer';
import type { RowLookups } from '@/components/admin/AppointmentRow';

import { api } from './api-client';

/** Services and staff of the business as id → name/colour lookups for rows, chips and the booking drawer. */
export function useBusinessLookups(businessId: string) {
  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const staffById = useMemo(
    () =>
      new Map<string, DrawerStaff & { color: string | null }>(
        (staff.data?.items ?? []).map((s) => [
          s.id,
          { name: s.displayName, hasLogin: s.hasLogin, color: s.color },
        ]),
      ),
    [staff.data],
  );
  const lookups = useMemo<RowLookups>(() => {
    const svc = new Map((services.data?.items ?? []).map((s) => [s.id, s.name]));
    return { serviceName: (id) => svc.get(id), staff: (id) => staffById.get(id) };
  }, [services.data, staffById]);
  return { lookups, staffById };
}
