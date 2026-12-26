import { queryKeys } from '@appointly/shared';
import { format, plural, reliabilityText } from '@appointly/shared/copy';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Field, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

const PAGE_SIZE = 25;

/**
 * Clients (web `ClientsPanels`): search by name, email or phone, reliability badge, tags, blocked; tap for detail.
 * shortcut: no CSV export on mobile (needs a share-sheet dependency), owners export on the web.
 */
export default function Clients() {
  const t = useCopy();
  const theme = useTheme();
  const { businessId } = useActiveBusiness();
  const [q, setQ] = useState('');
  const term = useDeferredValue(q.trim());
  const list = useInfiniteQuery({
    queryKey: queryKeys.clients(businessId, { q: term, limit: PAGE_SIZE }),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      api.call('clients.list', {
        query: {
          limit: PAGE_SIZE,
          ...(term ? { q: term } : {}),
          ...(pageParam ? { cursor: pageParam } : {}),
        },
        businessId,
        signal,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Screen title={t.clients.title}>
      <Field
        label={t.clients.search}
        hint={t.clients.searchHint}
        value={q}
        onChangeText={setQ}
        autoCorrect={false}
        autoCapitalize="none"
      />
      {list.error && !list.data ? (
        <ErrorNotice error={list.error} retry={() => void list.refetch()} />
      ) : list.isPending ? (
        <ActivityIndicator />
      ) : items.length === 0 ? (
        <Body>{term ? format(t.clients.noMatches, { q: term }) : t.clients.empty}</Body>
      ) : (
        <View>
          {items.map((c) => {
            const badge = reliabilityText(c.reliability, t);
            const contact = [c.phone, c.email].filter(Boolean).join(' · ');
            return (
              <Pressable
                key={c.id}
                accessibilityRole="link"
                onPress={() => {
                  router.push(`/client/${c.id}`);
                }}
                style={{
                  minHeight: 44,
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderColor: theme.colors.border,
                  gap: 2,
                }}
              >
                <Text style={{ color: theme.colors.ink, fontWeight: '700', fontSize: 16 }}>
                  {c.name}
                  {c.isBlocked ? ` · ${t.clients.blocked}` : ''}
                </Text>
                {badge ? (
                  <Text
                    style={{
                      color: c.reliability.badge === 'red' ? theme.colors.rose : theme.colors['ink-2'],
                    }}
                  >
                    {badge}
                  </Text>
                ) : null}
                {contact ? <Text style={{ color: theme.colors['ink-2'] }}>{contact}</Text> : null}
                <Text style={{ color: theme.colors['ink-3'] }}>
                  {[plural(t.locale, t.clients.visits, c.reliability.total), ...c.tags].join(' · ')}
                </Text>
              </Pressable>
            );
          })}
          {list.hasNextPage ? (
            <Button
              variant="ghost"
              label={t.clients.loadMore}
              busy={list.isFetchingNextPage}
              onPress={() => void list.fetchNextPage()}
            />
          ) : null}
          {list.error ? <ErrorNotice error={list.error} retry={() => void list.fetchNextPage()} /> : null}
        </View>
      )}
    </Screen>
  );
}
