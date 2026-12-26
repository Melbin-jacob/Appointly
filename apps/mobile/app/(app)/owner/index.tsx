import { type Appointment, dashboardWindows, intlLocale, queryKeys } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppointmentRow, ErrorNotice, StatCard, TabStrip } from '@/components/appointments';
import { Body, Notice, Screen } from '@/components/ui';
import { useActiveBusiness, useBusinessLookups } from '@/hooks/use-business';
import { useMe } from '@/hooks/use-me';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';

const TABS = ['today', 'upcoming', 'pending'] as const;
type Tab = (typeof TABS)[number];
const LIST_LIMIT = 50;
const ACTIVE = ['pending', 'accepted', 'completed', 'no_show'] as const;

/** Owner dashboard (web parity): today's figures, then Today / Upcoming / Pending lists in the shop's zone. */
export default function Dashboard() {
  const t = useCopy();
  const me = useMe();
  const biz = me.data?.activeBusiness;
  const { businessId, timezone } = useActiveBusiness();
  const lookups = useBusinessLookups(businessId);
  // One clock reading per mount, like the web; refetch on foreground refreshes the data.
  const [w] = useState(() => dashboardWindows(new Date(), timezone));
  const [tab, setTab] = useState<Tab>('today');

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

  const loc = intlLocale(t.locale);
  const money = new Intl.NumberFormat(loc, {
    style: 'currency',
    currency: profile.data?.business.currency ?? todayStats.data?.revenue.currency ?? 'CAD',
  });
  const counts = todayStats.data?.counts;
  const todayTotal = counts ? ACTIVE.reduce((n, s) => n + counts[s], 0) : 0;
  const stillToCome = (today.data?.items ?? []).filter(
    (a) =>
      (a.status === 'accepted' || a.status === 'pending') && Date.parse(a.start) > Date.parse(w.upcomingFrom),
  ).length;
  const pendingItems = pending.data?.items ?? [];
  const pendingLabel = pending.data?.nextCursor ? `${String(LIST_LIMIT)}+` : String(pendingItems.length);
  const rating = profile.data?.business.rating;
  const statsError = todayStats.error ?? monthStats.error ?? profile.error;

  const panes = { today, upcoming, pending } as const;
  const q = panes[tab];

  return (
    <Screen title={t.dashboard.title}>
      {biz ? <Body>{biz.name}</Body> : null}
      {biz?.subscriptionStatus === 'trialing' && biz.trialEndsAt ? (
        <Body>
          {format(t.dashboard.trialEnds, {
            date: new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeZone: timezone }).format(
              new Date(biz.trialEndsAt),
            ),
          })}
        </Body>
      ) : null}
      {biz && biz.subscriptionStatus !== 'trialing' && biz.subscriptionStatus !== 'active' ? (
        // Billing status: booking is paused (trial over, payment failed or canceled). Plans come in Phase 5.
        <Notice tone="info">{format(t.notify.owner.trialEndedBody, { business: biz.name })}</Notice>
      ) : null}

      <ErrorNotice
        error={statsError}
        retry={() => {
          void todayStats.refetch();
          void monthStats.refetch();
          void profile.refetch();
        }}
      />
      {todayStats.data && monthStats.data && profile.data ? (
        <View style={styles.grid} accessibilityLabel={t.dashboard.statsLabel}>
          <StatCard
            label={t.dashboard.stats.revenueToday}
            value={money.format(todayStats.data.revenue.amount)}
            hint={t.dashboard.stats.revenueHint}
            tone="gold"
          />
          <StatCard
            label={t.dashboard.stats.appointmentsToday}
            value={String(todayTotal)}
            hint={format(t.dashboard.stats.appointmentsHint, { n: stillToCome })}
          />
          <StatCard
            label={t.dashboard.stats.noShowRate}
            value={`${String(Math.round(monthStats.data.noShowRate))}%`}
            hint={t.dashboard.stats.noShowHint}
            tone={monthStats.data.noShowRate >= 20 ? 'rose' : 'ink'}
          />
          <StatCard
            label={t.dashboard.stats.rating}
            value={rating?.count ? `${rating.average.toFixed(1)}★` : '—'}
            hint={
              rating?.count
                ? plural(t.locale, t.dashboard.stats.ratingHint, rating.count)
                : t.dashboard.stats.ratingNone
            }
            tone="gold"
          />
        </View>
      ) : statsError ? null : (
        <ActivityIndicator />
      )}

      <TabStrip
        tabs={TABS}
        value={tab}
        onChange={setTab}
        label={(id) => t.dashboard.tabs[id]}
        badge={(id) => (id === 'pending' && pendingItems.length > 0 ? pendingLabel : null)}
      />
      {q.error && !q.data ? (
        <ErrorNotice error={q.error} retry={() => void q.refetch()} />
      ) : q.isPending ? (
        <ActivityIndicator />
      ) : q.data.items.length === 0 ? (
        <Body>{t.dashboard.empty[tab]}</Body>
      ) : (
        <View>
          {/* shortcut: plain list of ≤ 50 rows inside the screen's ScrollView; switch to FlatList if lists grow. */}
          {q.data.items.map((a) => (
            <AppointmentRow
              key={a.id}
              appt={a}
              timeZone={timezone}
              lookups={lookups}
              showDate={tab !== 'today'}
            />
          ))}
          {q.data.nextCursor ? (
            <Notice tone="info">{format(t.dashboard.more, { n: LIST_LIMIT })}</Notice>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
