'use client';

import { type Appointment, queryKeys } from '@appointly/shared';
import { dashboardWindows } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { AppointmentRow, type RowLookups } from '@/components/admin/AppointmentRow';
import { StatCard } from '@/components/admin/StatCard';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { numberFmt } from '@/lib/i18n/intl';
import { useRovingTabs } from '@/lib/use-roving-tabs';

const TABS = ['today', 'upcoming', 'pending'] as const;
type Tab = (typeof TABS)[number];
const LIST_LIMIT = 50;
const ACTIVE = ['pending', 'accepted', 'completed', 'no_show'] as const;

/** Owner dashboard: today's figures and the Today / Upcoming / Pending lists (business time zone). */
export function DashboardPanels() {
  const t = useCopy();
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
  const money = numberFmt(t.locale, { style: 'currency', currency });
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
  const tabs = useRovingTabs(TABS, tab, setTab);

  const panes: Record<Tab, { q: typeof today; empty: string; showDate: boolean }> = {
    today: { q: today, empty: t.dashboard.empty.today, showDate: false },
    upcoming: { q: upcoming, empty: t.dashboard.empty.upcoming, showDate: true },
    pending: { q: pending, empty: t.dashboard.empty.pending, showDate: true },
  };
  const pane = panes[tab];
  const statsError = todayStats.error ?? monthStats.error ?? profile.error;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="stats-title">
        <h2 id="stats-title" className="sr-only">
          {t.dashboard.statsLabel}
        </h2>
        <ApiErrorNotice error={statsError} retry />
        {todayStats.data && monthStats.data && profile.data ? (
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label={t.dashboard.stats.revenueToday}
              value={todayStats.data.revenue.amount}
              format={(v) => money.format(v)}
              hint={t.dashboard.stats.revenueHint}
              tone="gold"
            />
            <StatCard
              label={t.dashboard.stats.appointmentsToday}
              value={todayTotal}
              format={whole}
              hint={format(t.dashboard.stats.appointmentsHint, { n: stillToCome })}
            />
            <StatCard
              label={t.dashboard.stats.noShowRate}
              value={monthStats.data.noShowRate}
              format={(v) => `${whole(v)}%`}
              hint={t.dashboard.stats.noShowHint}
              tone={monthStats.data.noShowRate >= 20 ? 'rose' : 'ink'}
            />
            <StatCard
              label={t.dashboard.stats.rating}
              value={rating?.average ?? 0}
              format={(v) => (rating?.count ? `${v.toFixed(1)}★` : '—')}
              hint={
                rating?.count
                  ? plural(t.locale, t.dashboard.stats.ratingHint, rating.count)
                  : t.dashboard.stats.ratingNone
              }
              tone="gold"
            />
          </dl>
        ) : statsError ? null : (
          <p className="text-ink-3">{t.common.loading}</p>
        )}
      </section>

      <section
        aria-labelledby="appts-title"
        className="rounded-card border-border bg-card shadow-card border"
      >
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b px-4 pt-3">
          <h2 id="appts-title" className="sr-only">
            {t.dashboard.tabsLabel}
          </h2>
          <div role="tablist" aria-labelledby="appts-title" className="flex gap-1" onKeyDown={tabs.onKeyDown}>
            {TABS.map((tabId) => (
              <button
                key={tabId}
                ref={tabs.ref(tabId)}
                id={`tab-${tabId}`}
                role="tab"
                type="button"
                aria-selected={tab === tabId}
                aria-controls="dash-panel"
                tabIndex={tab === tabId ? 0 : -1}
                onClick={() => {
                  setTab(tabId);
                }}
                className={`-mb-px flex min-h-11 items-center gap-2 border-b-2 px-3 font-semibold ${
                  tab === tabId ? 'border-gold text-ink' : 'text-ink-3 hover:text-ink border-transparent'
                }`}
              >
                {t.dashboard.tabs[tabId]}
                {tabId === 'pending' && pendingItems.length > 0 ? (
                  <span
                    aria-label={format(t.dashboard.pendingCount, { n: pendingLabel })}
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
              <ApiErrorNotice error={pane.q.error} retry />
            </div>
          ) : pane.q.isPending ? (
            <p className="text-ink-3 p-4">{t.common.loading}</p>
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
                <p className="text-ink-3 px-4 pb-3 text-sm">{format(t.dashboard.more, { n: LIST_LIMIT })}</p>
              ) : null}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
