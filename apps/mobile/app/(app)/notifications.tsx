import { intlLocale, type Notification, queryKeys } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

const PAGE_SIZE = 25;

/**
 * In-app notifications (owner and staff), newest first. Titles and bodies arrive already in the recipient's
 * language (D-19). Tapping one about a booking marks it read and opens the booking.
 */
export default function Notifications() {
  const t = useCopy();
  const theme = useTheme();
  const { businessId, timezone } = useActiveBusiness();
  const qc = useQueryClient();
  const key = queryKeys.notifications(businessId);
  const list = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      api.call('notifications.list', {
        query: { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) },
        businessId,
        signal,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
  const markRead = useMutation({
    mutationFn: (n: Notification) => api.call('notifications.markRead', { params: { id: n.id }, businessId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  const when = new Intl.DateTimeFormat(intlLocale(t.locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Screen title={t.notifications.title}>
      <ErrorNotice
        error={list.error ?? markRead.error}
        retry={list.error ? () => void list.refetch() : undefined}
      />
      {list.isPending ? (
        <ActivityIndicator />
      ) : items.length === 0 ? (
        <Body>{t.notifications.empty}</Body>
      ) : (
        items.map((n) => {
          const text = (
            <>
              <Text style={{ color: theme.colors.ink, fontWeight: n.isRead ? '400' : '700', fontSize: 16 }}>
                {n.isRead ? n.title : `● ${t.notifications.unread} · ${n.title}`}
              </Text>
              <Text style={{ color: theme.colors['ink-2'] }}>{n.body}</Text>
              <Text style={{ color: theme.colors['ink-3'], fontSize: 12 }}>
                {when.format(new Date(n.createdAt))}
              </Text>
            </>
          );
          const box = { gap: 4, paddingVertical: 10, borderBottomWidth: 1, borderColor: theme.colors.border };
          const { appointmentId } = n;
          return appointmentId ? (
            <Pressable
              key={n.id}
              accessibilityRole="link"
              onPress={() => {
                if (!n.isRead) markRead.mutate(n);
                router.push(`/booking/${appointmentId}`);
              }}
              style={[box, { minHeight: 44 }]}
            >
              {text}
            </Pressable>
          ) : (
            <View key={n.id} style={box}>
              {text}
              {n.isRead ? null : (
                <Button
                  variant="ghost"
                  label={t.notifications.markRead}
                  accessibilityLabel={format(t.notifications.markReadLabel, { title: n.title })}
                  busy={markRead.isPending && markRead.variables.id === n.id}
                  onPress={() => {
                    markRead.mutate(n);
                  }}
                />
              )}
            </View>
          );
        })
      )}
      {list.hasNextPage ? (
        <Button
          variant="ghost"
          label={t.notifications.more}
          busy={list.isFetchingNextPage}
          onPress={() => void list.fetchNextPage()}
        />
      ) : null}
      <Button
        variant="ghost"
        label={t.staff.form.close}
        onPress={() => {
          router.back();
        }}
      />
    </Screen>
  );
}
