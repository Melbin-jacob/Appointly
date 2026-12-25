import type { AppointmentStatus } from '@appointly/shared';

import { useCopy } from '@/lib/i18n/client';

const TONE: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-bg text-amber border border-dashed border-amber',
  accepted: 'bg-teal-bg text-teal',
  completed: 'bg-paper text-ink-2',
  no_show: 'bg-rose-bg text-rose',
  declined: 'bg-paper text-ink-3',
  cancelled: 'bg-paper text-ink-3',
  expired: 'bg-paper text-ink-3',
};

export function StatusPill({ status }: { status: AppointmentStatus }) {
  const t = useCopy();
  return (
    <span
      className={`rounded-control inline-flex shrink-0 items-center px-2 py-0.5 text-xs font-semibold ${TONE[status]}`}
    >
      {t.status[status]}
    </span>
  );
}
