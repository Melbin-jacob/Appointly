'use client';

import type { Appointment } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import type { PendingRouting } from '@/lib/appointments';
import { useCopy } from '@/lib/i18n/client';
import type { useAppointmentActions } from '@/lib/use-appointment-actions';

import { ApiErrorNotice } from './ApiErrorNotice';

type Decide = ReturnType<typeof useAppointmentActions>['decide'];

/**
 * Admin routing for one pending request (PRD §2.3, D-08): when the assigned staff member has a login, the
 * owner's ✓/✕ are replaced by "⏳ Waiting for <Name>" + "Decide myself"; after 12 h without an answer (D-02)
 * the owner is asked directly.
 */
export function PendingDecision({
  appt,
  routing,
  staffName,
  decide,
  note,
}: {
  appt: Appointment;
  routing: PendingRouting;
  staffName: string;
  decide: Decide;
  /** Optional message to the client (the drawer has a field for it). */
  note?: string;
}) {
  const t = useCopy();
  const [overriding, setOverriding] = useState(false);
  const busy = decide.isPending && decide.variables.id === appt.id;
  const failed = decide.isError && decide.variables.id === appt.id ? decide.error : null;

  if (routing === 'lapsed') return <p className="text-ink-3 text-sm">{t.appointments.lapsed}</p>;

  if (routing === 'waiting' && !overriding) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="text-ink-2">{format(t.appointments.waitingFor, { name: staffName })}</span>
        <button
          type="button"
          onClick={() => {
            setOverriding(true);
          }}
          className="text-ink min-h-11 font-semibold underline underline-offset-4"
        >
          {t.appointments.decideMyself}
        </button>
      </p>
    );
  }

  const client = appt.client.name;
  return (
    <div className="flex flex-col gap-2">
      {routing === 'escalated' ? (
        <p className="bg-amber-bg text-ink rounded-control px-3 py-2 text-sm font-semibold">
          {format(t.appointments.escalated, { name: staffName })}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={busy}
          aria-label={format(t.appointments.acceptLabel, { client })}
          onClick={() => {
            decide.mutate({ id: appt.id, accepted: true, ...(note ? { note } : {}) });
          }}
        >
          {t.appointments.accept}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          aria-label={format(t.appointments.declineLabel, { client })}
          onClick={() => {
            decide.mutate({ id: appt.id, accepted: false, ...(note ? { note } : {}) });
          }}
        >
          {t.appointments.decline}
        </Button>
      </div>
      <ApiErrorNotice error={failed} />
    </div>
  );
}
