'use client';

import type { Locale } from '@appointly/shared';
import { queryKeys, type WaitlistEntry, type WaitlistQuery, type WaitlistStatus } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { TwoTapButton } from '@/components/ui/TwoTapButton';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';
import { wantedDates } from '@/lib/waitlist';

type View = WaitlistQuery['view'];

const joinedFmt = (locale: Locale) => dateFmt(locale, { dateStyle: 'medium' });

export function WaitlistPanels() {
  const t = useCopy();
  const { businessId } = useActiveBusiness();
  const [view, setView] = useState<View>('open');
  const [status, setStatus] = useState('');
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: queryKeys.waitlist(businessId, view),
    queryFn: () => api.call('waitlist.list', { query: { view }, businessId }),
  });
  const update = useMutation({
    mutationFn: (a: { entry: WaitlistEntry; status: WaitlistStatus }) =>
      api.call('waitlist.update', { params: { id: a.entry.id }, body: { status: a.status }, businessId }),
    onSuccess: async (r) => {
      setStatus(
        format(t.waitlist.saved, {
          name: r.entry.customer.name,
          status: t.waitlist.status[r.entry.status],
        }),
      );
      await qc.invalidateQueries({ queryKey: queryKeys.waitlist(businessId) });
    },
  });
  const set = (entry: WaitlistEntry, s: WaitlistStatus) => {
    setStatus('');
    update.mutate({ entry, status: s });
  };

  const items = list.data?.items ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t.waitlist.viewsLabel} className="flex gap-2">
        {(['open', 'closed'] as const).map((v) => (
          <Button
            key={v}
            type="button"
            variant={v === view ? 'primary' : 'ghost'}
            aria-pressed={v === view}
            onClick={() => {
              setView(v);
              setStatus('');
            }}
          >
            {t.waitlist[v]}
          </Button>
        ))}
      </div>
      <p role="status" className="text-success font-semibold empty:hidden">
        {status}
      </p>
      <ApiErrorNotice error={list.error ?? update.error} retry={Boolean(list.error)} />
      {list.isPending ? (
        <p className="text-ink-3">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-ink-2">{view === 'open' ? t.waitlist.empty : t.waitlist.emptyClosed}</p>
      ) : (
        <ul aria-label={t.waitlist.listLabel} className="flex flex-col gap-3">
          {items.map((e) => (
            <li
              key={e.id}
              className="rounded-card border-border bg-card flex flex-col gap-3 border p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {e.customer.name}
                  <span className="rounded-control bg-paper border-border border px-2 py-0.5 text-xs">
                    {t.waitlist.status[e.status]}
                  </span>
                </p>
                <p className="text-ink-2 text-sm">
                  {format(t.waitlist.wants, {
                    service: e.serviceName ?? t.waitlist.anyService,
                    staff: e.staffName ?? t.waitlist.anyone,
                  })}
                </p>
                <p className="text-sm">
                  {wantedDates(e, t)}
                  {e.preferredTime ? ` · ${e.preferredTime}` : ''}
                </p>
                <p className="flex flex-wrap gap-x-3 text-sm">
                  {e.customer.email ? (
                    <a className="text-gold-text underline" href={`mailto:${e.customer.email}`}>
                      {e.customer.email}
                    </a>
                  ) : null}
                  {e.customer.phone ? (
                    <a
                      className="text-gold-text underline"
                      href={`tel:${e.customer.phone.replace(/[^\d+]/g, '')}`}
                    >
                      {e.customer.phone}
                    </a>
                  ) : null}
                </p>
                <p className="text-ink-3 text-xs">
                  {format(t.waitlist.joined, { date: joinedFmt(t.locale).format(new Date(e.createdAt)) })}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {view === 'open' ? (
                  <>
                    {e.status === 'waiting' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={update.isPending}
                        aria-label={format(t.waitlist.actionLabel, {
                          action: t.waitlist.contacted,
                          name: e.customer.name,
                        })}
                        onClick={() => {
                          set(e, 'notified');
                        }}
                      >
                        {t.waitlist.contacted}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={update.isPending}
                      aria-label={format(t.waitlist.actionLabel, {
                        action: t.waitlist.booked,
                        name: e.customer.name,
                      })}
                      onClick={() => {
                        set(e, 'booked');
                      }}
                    >
                      {t.waitlist.booked}
                    </Button>
                    <TwoTapButton
                      label={t.waitlist.remove}
                      ariaLabel={format(t.waitlist.actionLabel, {
                        action: t.waitlist.remove,
                        name: e.customer.name,
                      })}
                      disabled={update.isPending}
                      onConfirm={() => {
                        set(e, 'expired');
                      }}
                    />
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={update.isPending}
                    aria-label={format(t.waitlist.actionLabel, {
                      action: t.waitlist.restore,
                      name: e.customer.name,
                    })}
                    onClick={() => {
                      set(e, 'waiting');
                    }}
                  >
                    {t.waitlist.restore}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
