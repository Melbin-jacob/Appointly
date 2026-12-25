'use client';

import type { Locale } from '@appointly/shared';
import type { PendingRequest } from '@appointly/shared';
import { format } from '@appointly/shared/copy';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { AppointmentRow } from '@/components/admin/AppointmentRow';
import { Button } from '@/components/ui/button';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';
import { warningText } from '@/lib/portal/warnings';

import { usePortal, usePortalQuery, usePortalWrite } from './PortalContext';
import { useServiceLookups } from './useServiceLookups';

const when = (iso: string, timeZone: string, locale: Locale) =>
  dateFmt(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(iso));

/** Requests addressed to me (PRD §2.3): ✓ Accept / ✕ Decline with warnings, then "Booking updates". */
export function RequestsTab() {
  const t = useCopy();
  const { timeZone } = usePortal();
  const pending = usePortalQuery('pending', (s) => s.pending);
  const updates = usePortalQuery('updates', (s) => s.updates);
  const lookups = useServiceLookups();

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="requests-title" className="flex flex-col gap-2">
        <div>
          <h2 id="requests-title" className="text-2xl">
            {t.portal.requests.title}
          </h2>
          <p className="text-ink-2">{t.portal.requests.intro}</p>
        </div>
        <ApiErrorNotice error={pending.error} retry />
        {pending.isPending ? (
          <p className="text-ink-3">{t.common.loading}</p>
        ) : (pending.data ?? []).length === 0 ? (
          <p className="text-ink-3">{t.portal.requests.empty}</p>
        ) : (
          <ul aria-labelledby="requests-title" className="rounded-card border-border bg-card border">
            {(pending.data ?? []).map((r) => (
              <AppointmentRow
                key={r.id}
                appt={r}
                timeZone={timeZone}
                lookups={lookups}
                showDate
                hideStaff
                actions={<Decision request={r} />}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="updates-title" className="flex flex-col gap-2">
        <div>
          <h2 id="updates-title" className="text-xl">
            {t.portal.updates.title}
          </h2>
          <p className="text-ink-2">{t.portal.updates.intro}</p>
        </div>
        <ApiErrorNotice error={updates.error} retry />
        {updates.isPending ? (
          <p className="text-ink-3">{t.common.loading}</p>
        ) : (updates.data ?? []).length === 0 ? (
          <p className="text-ink-3">{t.portal.updates.empty}</p>
        ) : (
          <ul aria-labelledby="updates-title" className="flex flex-col gap-1">
            {(updates.data ?? []).map((a) => (
              <li key={a.id} className="text-ink-2 [overflow-wrap:anywhere]">
                <span className={a.status === 'declined' ? 'text-rose' : 'text-success'}>
                  {a.status === 'declined' ? t.portal.updates.declined : t.portal.updates.accepted}
                </span>
                {' · '}
                <span className="font-semibold">{a.client.name}</span>
                {' · '}
                {lookups.serviceName(a.serviceId) ?? t.dashboard.unknownService} ·{' '}
                {when(a.start, timeZone, t.locale)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Decision({ request }: { request: PendingRequest }) {
  const t = useCopy();
  const { timeZone } = usePortal();
  const at = when(request.start, timeZone, t.locale);
  const decide = usePortalWrite(
    'pending',
    (s, accepted: boolean) => s.decide(request.id, accepted),
    (accepted) => (accepted ? t.portal.requests.accepted : t.portal.requests.declined),
  );
  return (
    <div className="flex flex-col gap-2">
      {request.note ? (
        <p className="text-ink-2 text-sm [overflow-wrap:anywhere] italic">“{request.note}”</p>
      ) : null}
      {request.availabilityWarning ? (
        <p className="text-amber text-sm font-semibold">{warningText(request.availabilityWarning, t)}</p>
      ) : null}
      {request.holdExpiresAt ? (
        <p className="text-ink-3 text-xs">
          {format(t.portal.requests.hold, { when: when(request.holdExpiresAt, timeZone, t.locale) })}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={decide.isPending}
          aria-label={format(t.portal.requests.acceptLabel, { client: request.client.name, when: at })}
          onClick={() => {
            decide.mutate(true);
          }}
        >
          {t.portal.requests.accept}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={decide.isPending}
          aria-label={format(t.portal.requests.declineLabel, { client: request.client.name, when: at })}
          onClick={() => {
            decide.mutate(false);
          }}
        >
          {t.portal.requests.decline}
        </Button>
      </div>
      <ApiErrorNotice error={decide.error} />
    </div>
  );
}
