'use client';

import { type Appointment, queryKeys } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { AppointmentDrawer, type DrawerStaff } from '@/components/admin/AppointmentDrawer';
import { AppointmentRow, type RowLookups } from '@/components/admin/AppointmentRow';
import { BookingModal } from '@/components/admin/BookingModal';
import { PendingDecision } from '@/components/admin/PendingDecision';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api-client';
import { APPOINTMENT_TABS, type AppointmentTab, pendingRouting, TAB_QUERY } from '@/lib/appointments';
import { useAppointmentActions } from '@/lib/use-appointment-actions';
import { useRovingTabs } from '@/lib/use-roving-tabs';

const PAGE_SIZE = 25;

/** Appointments by status (PRD §5.2): tabs, "Load more" paging, pending routing and the detail drawer. */
export function AppointmentsPanels() {
  const { businessId, timezone, staffId: myStaffId } = useActiveBusiness();
  const [tab, setTab] = useState<AppointmentTab>('pending');
  const [opened, setOpened] = useState<Appointment | null>(null);
  const [creating, setCreating] = useState(false);
  const [booked, setBooked] = useState<string | null>(null);
  const tabs = useRovingTabs(APPOINTMENT_TABS, tab, setTab);
  const { decide } = useAppointmentActions(businessId);

  const listQuery = (t: AppointmentTab) => {
    const { status, order } = TAB_QUERY[t];
    return {
      queryKey: queryKeys.appointments(businessId, { view: 'paged', status, order, limit: PAGE_SIZE }),
      initialPageParam: null as string | null,
      queryFn: ({ pageParam, signal }: { pageParam: string | null; signal: AbortSignal }) =>
        api.call('appointments.list', {
          query: {
            status: [...status],
            order,
            limit: PAGE_SIZE,
            ...(pageParam ? { cursor: pageParam } : {}),
          },
          businessId,
          signal,
        }),
      getNextPageParam: (last: { nextCursor: string | null }) => last.nextCursor,
    };
  };
  // Pending is always loaded (for the tab badge); other tabs load when opened.
  const pending = useInfiniteQuery(listQuery('pending'));
  const current = useInfiniteQuery({ ...listQuery(tab), enabled: tab !== 'pending' });
  const q = tab === 'pending' ? pending : current;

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

  const pendingItems = pending.data?.pages.flatMap((p) => p.items) ?? [];
  const pendingLabel = pending.hasNextPage ? `${String(pendingItems.length)}+` : String(pendingItems.length);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  // "Now" for hold/routing checks = when this list was last fetched (refetch on focus keeps it fresh).
  const now = q.dataUpdatedAt;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div aria-live="polite" className="min-w-0 flex-1">
          {booked ? <Notice tone="success">{booked}</Notice> : null}
        </div>
        <Button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setBooked(null);
            setCreating(true);
          }}
        >
          {en.bookingForm.open}
        </Button>
      </div>
      <section aria-labelledby="appts-tabs" className="rounded-card border-border bg-card shadow-card border">
        <h2 id="appts-tabs" className="sr-only">
          {en.appointments.tabsLabel}
        </h2>
        <div className="border-border overflow-x-auto border-b px-4 pt-3">
          <div role="tablist" aria-labelledby="appts-tabs" className="flex gap-1" onKeyDown={tabs.onKeyDown}>
            {APPOINTMENT_TABS.map((t) => (
              <button
                key={t}
                ref={tabs.ref(t)}
                id={`appts-tab-${t}`}
                role="tab"
                type="button"
                aria-selected={tab === t}
                aria-controls="appts-panel"
                tabIndex={tab === t ? 0 : -1}
                onClick={() => {
                  setTab(t);
                }}
                className={`-mb-px flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 font-semibold whitespace-nowrap ${
                  tab === t ? 'border-gold text-ink' : 'text-ink-3 hover:text-ink border-transparent'
                }`}
              >
                {en.appointments.tabs[t]}
                {t === 'pending' && pendingItems.length > 0 ? (
                  <span
                    aria-label={format(en.dashboard.pendingCount, { n: pendingLabel })}
                    className="bg-amber text-on-gold rounded-full px-1.5 text-xs"
                  >
                    {pendingLabel}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        <div id="appts-panel" role="tabpanel" aria-labelledby={`appts-tab-${tab}`} tabIndex={0}>
          {q.error && !q.data ? (
            <div className="p-4">
              <ApiErrorNotice error={q.error} onRetry={() => void q.refetch()} />
            </div>
          ) : q.isPending ? (
            <p className="text-ink-3 p-4">{en.common.loading}</p>
          ) : items.length === 0 ? (
            <p className="text-ink-3 p-4">{en.appointments.empty[tab]}</p>
          ) : (
            <>
              <ul>
                {items.map((a) => (
                  <AppointmentRow
                    key={a.id}
                    appt={a}
                    timeZone={timezone}
                    lookups={lookups}
                    showDate
                    onOpen={() => {
                      setOpened(a);
                    }}
                    actions={
                      a.status === 'pending' ? (
                        <PendingDecision
                          appt={a}
                          routing={pendingRouting(a, staffById.get(a.staffId), myStaffId, now)}
                          staffName={staffById.get(a.staffId)?.name ?? en.dashboard.unknownStaff}
                          decide={decide}
                        />
                      ) : undefined
                    }
                  />
                ))}
              </ul>
              {q.hasNextPage ? (
                <div className="p-4">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={q.isFetchingNextPage}
                    onClick={() => void q.fetchNextPage()}
                  >
                    {q.isFetchingNextPage ? en.common.loading : en.appointments.loadMore}
                  </Button>
                </div>
              ) : null}
              {q.error ? (
                <div className="px-4 pb-4">
                  <ApiErrorNotice error={q.error} onRetry={() => void q.refetch()} />
                </div>
              ) : null}
            </>
          )}
        </div>

        {opened ? (
          <AppointmentDrawer
            key={opened.id}
            appt={opened}
            timeZone={timezone}
            lookups={lookups}
            staff={(id) => staffById.get(id)}
            myStaffId={myStaffId}
            businessId={businessId}
            onClose={() => {
              setOpened(null);
            }}
          />
        ) : null}
      </section>
      {creating ? (
        <BookingModal
          mode={{ kind: 'new' }}
          businessId={businessId}
          timeZone={timezone}
          onClose={() => {
            setCreating(false);
          }}
          onSaved={(appt) => {
            setBooked(format(en.bookingForm.created, { client: appt.client.name }));
            setTab('confirmed');
          }}
        />
      ) : null}
    </div>
  );
}
