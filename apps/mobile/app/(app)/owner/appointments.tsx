import {
  APPOINTMENT_TABS,
  type AppointmentTab,
  pendingRouting,
  queryKeys,
  TAB_QUERY,
} from '@appointly/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AppointmentRow, ErrorNotice, PendingDecision, TabStrip } from '@/components/appointments';
import { Body, Button, Screen } from '@/components/ui';
import { useActiveBusiness, useAppointmentActions, useBusinessLookups } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';

const PAGE_SIZE = 25;

/** Appointments by status (web parity): six tabs, Load more, and pending-request routing with ✓ / ✕. */
export default function Appointments() {
  const t = useCopy();
  const { businessId, timezone, staffId } = useActiveBusiness();
  const lookups = useBusinessLookups(businessId);
  const { decide } = useAppointmentActions(businessId);
  const [tab, setTab] = useState<AppointmentTab>('pending');

  const listQuery = (tabId: AppointmentTab) => {
    const { status, order } = TAB_QUERY[tabId];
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
  // Pending is always loaded (for the tab badge); the other tabs load when opened.
  const pending = useInfiniteQuery(listQuery('pending'));
  const current = useInfiniteQuery({ ...listQuery(tab), enabled: tab !== 'pending' });
  const q = tab === 'pending' ? pending : current;

  const pendingItems = pending.data?.pages.flatMap((p) => p.items) ?? [];
  const pendingLabel = pending.hasNextPage ? `${String(pendingItems.length)}+` : String(pendingItems.length);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Screen title={t.shell.nav.appointments}>
      <Button
        label={t.bookingForm.open}
        onPress={() => {
          router.push('/booking/form');
        }}
      />
      <TabStrip
        tabs={APPOINTMENT_TABS}
        value={tab}
        onChange={setTab}
        label={(id) => t.appointments.tabs[id]}
        badge={(id) => (id === 'pending' && pendingItems.length > 0 ? pendingLabel : null)}
      />
      {q.error && !q.data ? (
        <ErrorNotice error={q.error} retry={() => void q.refetch()} />
      ) : q.isPending ? (
        <ActivityIndicator />
      ) : items.length === 0 ? (
        <Body>{t.appointments.empty[tab]}</Body>
      ) : (
        <View>
          {/* shortcut: rows rendered in the screen's ScrollView, 25 per page; move to FlatList if pages get long. */}
          {items.map((a) => (
            <AppointmentRow
              key={a.id}
              appt={a}
              timeZone={timezone}
              lookups={lookups}
              showDate
              onOpen={() => {
                router.push(`/booking/${a.id}`);
              }}
              actions={
                a.status === 'pending' ? (
                  <PendingDecision
                    appt={a}
                    routing={pendingRouting(a, lookups.staff(a.staffId), staffId, q.dataUpdatedAt)}
                    staffName={lookups.staff(a.staffId)?.name ?? t.dashboard.unknownStaff}
                    decide={decide}
                  />
                ) : undefined
              }
            />
          ))}
          {q.hasNextPage ? (
            <Button
              variant="ghost"
              label={t.appointments.loadMore}
              busy={q.isFetchingNextPage}
              onPress={() => void q.fetchNextPage()}
            />
          ) : null}
          <ErrorNotice error={q.error} retry={() => void q.refetch()} />
        </View>
      )}
    </Screen>
  );
}
