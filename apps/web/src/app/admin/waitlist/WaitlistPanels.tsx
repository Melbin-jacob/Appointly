'use client';

import { queryKeys, type WaitlistEntry, type WaitlistQuery, type WaitlistStatus } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { TwoTapButton } from '@/components/ui/TwoTapButton';
import { api } from '@/lib/api-client';
import { wantedDates } from '@/lib/waitlist';

type View = WaitlistQuery['view'];

const joinedFmt = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium' });

export function WaitlistPanels() {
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
        format(en.waitlist.saved, {
          name: r.entry.customer.name,
          status: en.waitlist.status[r.entry.status],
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
      <div role="group" aria-label={en.waitlist.viewsLabel} className="flex gap-2">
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
            {en.waitlist[v]}
          </Button>
        ))}
      </div>
      <p role="status" className="text-success font-semibold empty:hidden">
        {status}
      </p>
      <ApiErrorNotice
        error={list.error ?? update.error}
        onRetry={list.error ? () => void list.refetch() : undefined}
      />
      {list.isPending ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-ink-2">{view === 'open' ? en.waitlist.empty : en.waitlist.emptyClosed}</p>
      ) : (
        <ul aria-label={en.waitlist.listLabel} className="flex flex-col gap-3">
          {items.map((e) => (
            <li
              key={e.id}
              className="rounded-card border-border bg-card flex flex-col gap-3 border p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {e.customer.name}
                  <span className="rounded-control bg-paper border-border border px-2 py-0.5 text-xs">
                    {en.waitlist.status[e.status]}
                  </span>
                </p>
                <p className="text-ink-2 text-sm">
                  {format(en.waitlist.wants, {
                    service: e.serviceName ?? en.waitlist.anyService,
                    staff: e.staffName ?? en.waitlist.anyone,
                  })}
                </p>
                <p className="text-sm">
                  {wantedDates(e)}
                  {e.preferredTime ? ` · ${e.preferredTime}` : ''}
                </p>
                <p className="flex flex-wrap gap-x-3 text-sm">
                  {e.customer.email ? (
                    <a className="text-gold underline" href={`mailto:${e.customer.email}`}>
                      {e.customer.email}
                    </a>
                  ) : null}
                  {e.customer.phone ? (
                    <a
                      className="text-gold underline"
                      href={`tel:${e.customer.phone.replace(/[^\d+]/g, '')}`}
                    >
                      {e.customer.phone}
                    </a>
                  ) : null}
                </p>
                <p className="text-ink-3 text-xs">
                  {format(en.waitlist.joined, { date: joinedFmt.format(new Date(e.createdAt)) })}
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
                        aria-label={format(en.waitlist.actionLabel, {
                          action: en.waitlist.contacted,
                          name: e.customer.name,
                        })}
                        onClick={() => {
                          set(e, 'notified');
                        }}
                      >
                        {en.waitlist.contacted}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={update.isPending}
                      aria-label={format(en.waitlist.actionLabel, {
                        action: en.waitlist.booked,
                        name: e.customer.name,
                      })}
                      onClick={() => {
                        set(e, 'booked');
                      }}
                    >
                      {en.waitlist.booked}
                    </Button>
                    <TwoTapButton
                      label={en.waitlist.remove}
                      ariaLabel={format(en.waitlist.actionLabel, {
                        action: en.waitlist.remove,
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
                    aria-label={format(en.waitlist.actionLabel, {
                      action: en.waitlist.restore,
                      name: e.customer.name,
                    })}
                    onClick={() => {
                      set(e, 'waiting');
                    }}
                  >
                    {en.waitlist.restore}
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
