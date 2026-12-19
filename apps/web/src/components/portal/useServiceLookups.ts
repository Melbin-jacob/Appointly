'use client';

import { useMemo } from 'react';

import type { RowLookups } from '@/components/admin/AppointmentRow';

import { usePortalQuery } from './PortalContext';

/** Service names for booking rows; the staff chip is hidden in the portal (it's always the viewer). */
export function useServiceLookups(): RowLookups {
  const services = usePortalQuery('services', (s) => s.services);
  return useMemo(() => {
    const names = new Map((services.data ?? []).map((s) => [s.id, s.name]));
    return { serviceName: (id) => names.get(id), staff: () => undefined };
  }, [services.data]);
}
