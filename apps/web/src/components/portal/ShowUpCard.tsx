'use client';

import { format } from '@appointly/shared/copy';
import { useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';

import { usePortal, usePortalQuery, usePortalWrite } from './PortalContext';

/**
 * Show-up prompt (PRD §2.3): from start + 5 min the assigned staff member is asked "Did <Client> show up?"
 * with ✓ / ✕. A card pinned to the bottom of the portal, one booking at a time.
 */
export function ShowUpCard() {
  const t = useCopy();
  const { timeZone } = usePortal();
  const due = usePortalQuery('showUpDue', (s) => s.showUpDue);
  // Answered here: hidden at once (live data drops it on refresh; the preview never changes).
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const next = (due.data ?? []).find((d) => !answered.includes(d.id));
  const answer = usePortalWrite(
    'showUpDue',
    (s, v: { id: string; client: string; showed: boolean }) => s.showUp(v.id, v.showed),
    (v) => format(v.showed ? t.portal.showUp.showed : t.portal.showUp.noShow, { client: v.client }),
  );
  if (!next) return null;
  const time = dateFmt(t.locale, { timeStyle: 'short', timeZone }).format(new Date(next.startsAt));
  const reply = (showed: boolean) => {
    answer.mutate(
      { id: next.id, client: next.clientName, showed },
      {
        onSuccess: () => {
          setAnswered((a) => [...a, next.id]);
        },
      },
    );
  };
  const btn =
    'rounded-full flex size-12 shrink-0 items-center justify-center text-xl font-bold disabled:opacity-50';

  return (
    <section
      aria-label={t.portal.showUp.label}
      className="rounded-card border-gold bg-card sticky bottom-4 z-10 flex flex-wrap items-center gap-3 border-2 p-4 shadow-lg"
    >
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <p className="font-semibold">{format(t.portal.showUp.question, { client: next.clientName })}</p>
        <p className="text-ink-3 text-sm">{format(t.portal.showUp.when, { time })}</p>
      </div>
      <button
        type="button"
        disabled={answer.isPending}
        aria-label={format(t.portal.showUp.yesLabel, { client: next.clientName })}
        onClick={() => {
          reply(true);
        }}
        className={`${btn} bg-success text-on-success`}
      >
        <span aria-hidden="true">{t.portal.showUp.yes}</span>
      </button>
      <button
        type="button"
        disabled={answer.isPending}
        aria-label={format(t.portal.showUp.noLabel, { client: next.clientName })}
        onClick={() => {
          reply(false);
        }}
        className={`${btn} bg-rose text-on-rose`}
      >
        <span aria-hidden="true">{t.portal.showUp.no}</span>
      </button>
      {answer.error ? (
        <div className="w-full">
          <ApiErrorNotice error={answer.error} />
        </div>
      ) : null}
    </section>
  );
}
