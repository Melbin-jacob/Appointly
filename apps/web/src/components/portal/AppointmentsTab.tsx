'use client';

import { en } from '@appointly/shared/copy';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { AppointmentRow } from '@/components/admin/AppointmentRow';

import { usePortal, usePortalQuery } from './PortalContext';
import { useServiceLookups } from './useServiceLookups';

/** My confirmed bookings, soonest first (the show-up question has its own card). */
export function AppointmentsTab() {
  const { timeZone } = usePortal();
  const upcoming = usePortalQuery('upcoming', (s) => s.upcoming);
  const lookups = useServiceLookups();
  const items = upcoming.data ?? [];
  return (
    <section aria-labelledby="mine-title" className="flex flex-col gap-2">
      <div>
        <h2 id="mine-title" className="text-2xl">
          {en.portal.appointments.title}
        </h2>
        <p className="text-ink-2">{en.portal.appointments.intro}</p>
      </div>
      <ApiErrorNotice error={upcoming.error} onRetry={() => void upcoming.refetch()} />
      {upcoming.isPending ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-ink-3">{en.portal.appointments.empty}</p>
      ) : (
        <ul aria-labelledby="mine-title" className="rounded-card border-border bg-card border">
          {items.map((a) => (
            <AppointmentRow key={a.id} appt={a} timeZone={timeZone} lookups={lookups} showDate hideStaff />
          ))}
        </ul>
      )}
    </section>
  );
}
