import type { Appointment } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import type { ReactNode } from 'react';

import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';

import { StatusPill } from './StatusPill';

export interface RowLookups {
  serviceName: (id: string) => string | undefined;
  staff: (id: string) => { name: string; color: string | null } | undefined;
}

/**
 * One booking: time + duration, client (with the red reliability badge at ≥ 2 no-shows), service, the staff
 * member's colour chip and the status. Times are shown in the business's zone.
 */
export function AppointmentRow({
  appt,
  timeZone,
  lookups,
  showDate = false,
  onOpen,
  actions,
  hideStaff = false,
}: {
  appt: Appointment;
  timeZone: string;
  lookups: RowLookups;
  showDate?: boolean;
  /** Makes the client name a button that opens the booking's details. */
  onOpen?: () => void;
  /** Shown under the row (e.g. pending-request decisions). */
  actions?: ReactNode;
  /** Staff portal: every booking is the viewer's own, so the staff chip adds nothing. */
  hideStaff?: boolean;
}) {
  const t = useCopy();
  const start = new Date(appt.start);
  const minutes = Math.round((Date.parse(appt.end) - start.getTime()) / 60_000);
  const time = dateFmt(t.locale, { timeStyle: 'short', timeZone }).format(start);
  const day = dateFmt(t.locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(start);
  const staff = lookups.staff(appt.staffId);
  const { badge, noShows } = appt.client.reliability;

  return (
    <li className="border-border flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 last:border-b-0">
      <div className="w-24 shrink-0">
        {showDate ? <p className="text-ink-3 text-xs">{day}</p> : null}
        <p className="font-semibold">
          <time dateTime={appt.start}>{time}</time>
        </p>
        <p className="text-ink-3 text-xs">{format(t.dashboard.duration, { n: minutes })}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold [overflow-wrap:anywhere]">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              aria-haspopup="dialog"
              aria-label={format(t.appointments.openDetails, { client: appt.client.name })}
              className="text-start underline-offset-4 hover:underline"
            >
              {appt.client.name}
            </button>
          ) : (
            appt.client.name
          )}
          {badge === 'red' ? (
            <span className="bg-rose-bg text-rose rounded-control px-1.5 text-xs font-semibold">
              ⚠ {plural(t.locale, t.dashboard.riskBadge, noShows)}
            </span>
          ) : null}
        </p>
        <p className="text-ink-2 text-sm [overflow-wrap:anywhere]">
          {lookups.serviceName(appt.serviceId) ?? t.dashboard.unknownService}
        </p>
      </div>
      {hideStaff ? null : (
        <span className="text-ink-2 flex min-w-0 items-center gap-2 text-sm">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: staff?.color ?? 'var(--gold)' }}
          />
          <span className="[overflow-wrap:anywhere]">{staff?.name ?? t.dashboard.unknownStaff}</span>
        </span>
      )}
      <StatusPill status={appt.status} />
      {actions ? <div className="basis-full">{actions}</div> : null}
    </li>
  );
}
