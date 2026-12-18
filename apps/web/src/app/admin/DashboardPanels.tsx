'use client';

import { type Appointment, queryKeys } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useQuery } from '@tanstack/react-query';
import { type KeyboardEvent, useMemo, useRef, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { AppointmentRow, type RowLookups } from '@/components/admin/AppointmentRow';
import { StatCard } from '@/components/admin/StatCard';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { api } from '@/lib/api-client';
import { dashboardWindows } from '@/lib/dashboard';

const TABS = ['today', 'upcoming', 'pending'] as const;
type Tab = (typeof TABS)[number];
const LIST_LIMIT = 50;
const ACTIVE = ['pending', 'accepted', 'completed', 'no_show'] as const;

/** Owner dashboard: today's figures and the Today / Upcoming / Pending lists (business time zone). */
export function DashboardPanels() {
  const { businessId, timezone } = useActiveBusiness();
  // One clock reading per mount: the windows stay stable across re-renders (refetch on focus refreshes data).
  const [w] = useState(() => dashboardWindows(new Date(), timezone));

  const profile = useQuery({
    queryKey: queryKeys.business(businessId),
    queryFn: ({ signal }) => api.call('business.get', { businessId, signal }),
  });
  const todayStats = useQuery({
    queryKey: queryKeys.analytics(businessId, w.today, w.today),
    queryFn: ({ signal }) =>
      api.call('analytics.summary', { query: { from: w.today, to: w.today }, businessId, signal }),
  });
  const monthStats = useQuery({
    queryKey: queryKeys.analytics(businessId, w.last30From, w.today),
    queryFn: ({ signal }) =>
      api.call('analytics.summary', { query: { from: w.last30From, to: w.today }, businessId, signal }),
  });
  const list = (filters: { status: readonly Appointment['status'][]; from: string; to?: string }) => ({
    queryKey: queryKeys.appointments(businessId, { ...filters, limit: LIST_LIMIT }),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      api.call('appointments.list', {
        query: { ...filters, status: [...filters.status], limit: LIST_LIMIT },
        businessId,
        signal,
      }),
  });
  const today = useQuery(list({ status: ACTIVE, from: w.todayFrom, to: w.todayTo }));
  const upcoming = useQuery(
    list({ status: ['pending', 'accepted'], from: w.upcomingFrom, to: w.upcomingTo }),
  );
  const pending = useQuery(list({ status: ['pending'], from: w.upcomingFrom }));
  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });

  const lookups = useMemo<RowLookups>(() => {
    const svc = new Map((services.data?.items ?? []).map((s) => [s.id, s.name]));
    const st = new Map((staff.data?.items ?? []).map((s) => [s.id, { name: s.displayName, color: s.color }]));
    return { serviceName: (id) => svc.get(id), staff: (id) => st.get(id) };
  }, [services.data, staff.data]);

  const currency = profile.data?.business.currency ?? todayStats.data?.revenue.currency ?? 'CAD';
  const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency });
  const whole = (v: number) => String(Math.round(v));
  const counts = todayStats.data?.counts;
  const todayTotal = counts ? ACTIVE.reduce((n, s) => n + counts[s], 0) : 0;
  const stillToCome = (today.data?.items ?? []).filter(
    (a) =>
      (a.status === 'accepted' || a.status === 'pending') && Date.parse(a.start) > Date.parse(w.upcomingFrom),
  ).length;
  const pendingItems = pending.data?.items ?? [];
  const pendingLabel = pending.data?.nextCursor ? `${String(LIST_LIMIT)}+` : String(pendingItems.length);
  const rating = profile.data?.business.rating;

  const [tab, setTab] = useState<Tab>('today');
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const onTabKey = (e: KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    // Arrow keys follow reading direction, so they mirror under RTL.
    const dir = document.documentElement.dir === 'rtl' ? -1 : 1;
    let target: Tab | undefined;
    if (e.key === 'ArrowRight') target = TABS[(i + dir + TABS.length) % TABS.length];
    else if (e.key === 'ArrowLeft') target = TABS[(i - dir + TABS.length) % TABS.length];
    else if (e.key === 'Home') target = TABS[0];
    else if (e.key === 'End') target = TABS[TABS.length - 1];
    if (!target) return;
    e.preventDefault();
    setTab(target);
    tabRefs.current[target]?.focus();
  };

  const panes: Record<Tab, { q: typeof today; empty: string; showDate: boolean }> = {
    today: { q: today, empty: en.dashboard.empty.today, showDate: false },
    upcoming: { q: upcoming, empty: en.dashboard.empty.upcoming, showDate: true },
    pending: { q: pending, empty: en.dashboard.empty.pending, showDate: true },
  };
  const pane = panes[tab];
  const statsError = todayStats.error ?? monthStats.error ?? profile.error;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="stats-title">
        <h2 id="stats-title" className="sr-only">
          {en.dashboard.statsLabel}
        </h2>
        <ApiErrorNotice error={statsError} />
        {todayStats.data && monthStats.data && profile.data ? (
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label={en.dashboard.stats.revenueToday}
              value={todayStats.data.revenue.amount}
              format={(v) => money.format(v)}
              hint={en.dashboard.stats.revenueHint}
              tone="gold"
            />
            <StatCard
              label={en.dashboard.stats.appointmentsToday}
              value={todayTotal}
              format={whole}
              hint={format(en.dashboard.stats.appointmentsHint, { n: stillToCome })}
            />
            <StatCard
              label={en.dashboard.stats.noShowRate}
              value={monthStats.data.noShowRate}
              format={(v) => `${whole(v)}%`}
              hint={en.dashboard.stats.noShowHint}
              tone={monthStats.data.noShowRate >= 20 ? 'rose' : 'ink'}
            />
            <StatCard
              label={en.dashboard.stats.rating}
              value={rating?.average ?? 0}
              format={(v) => (rating?.count ? `${v.toFixed(1)}★` : '—')}
              hint={
                rating?.count
                  ? format(en.dashboard.stats.ratingHint, { n: rating.count })
                  : en.dashboard.stats.ratingNone
              }
              tone="gold"
            />
          </dl>
        ) : statsError ? null : (
          <p className="text-ink-3">{en.common.loading}</p>
        )}
      </section>

      <section
        aria-labelledby="appts-title"
        className="rounded-card border-border bg-card shadow-card border"
      >
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b px-4 pt-3">
          <h2 id="appts-title" className="sr-only">
            {en.dashboard.tabsLabel}
          </h2>
          <div role="tablist" aria-labelledby="appts-title" className="flex gap-1" onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button
                key={t}
                ref={(el) => {
                  tabRefs.current[t] = el;
                }}
                id={`tab-${t}`}
                role="tab"
                type="button"
                aria-selected={tab === t}
                aria-controls="dash-panel"
                tabIndex={tab === t ? 0 : -1}
                onClick={() => {
                  setTab(t);
                }}
                className={`-mb-px flex min-h-11 items-center gap-2 border-b-2 px-3 font-semibold ${
                  tab === t ? 'border-gold text-ink' : 'text-ink-3 hover:text-ink border-transparent'
                }`}
              >
                {en.dashboard.tabs[t]}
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
        <div id="dash-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
          {pane.q.error ? (
            <div className="p-4">
              <ApiErrorNotice error={pane.q.error} onRetry={() => void pane.q.refetch()} />
            </div>
          ) : pane.q.isPending ? (
            <p className="text-ink-3 p-4">{en.common.loading}</p>
          ) : pane.q.data.items.length === 0 ? (
            <p className="text-ink-3 p-4">{pane.empty}</p>
          ) : (
            <>
              <ul>
                {pane.q.data.items.map((a) => (
                  <AppointmentRow
                    key={a.id}
                    appt={a}
                    timeZone={timezone}
                    lookups={lookups}
                    showDate={pane.showDate}
                  />
                ))}
              </ul>
              {pane.q.data.nextCursor ? (
                <p className="text-ink-3 px-4 pb-3 text-sm">{format(en.dashboard.more, { n: LIST_LIMIT })}</p>
              ) : null}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
