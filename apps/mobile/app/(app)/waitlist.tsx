import {
  intlLocale,
  queryKeys,
  type WaitlistEntry,
  type WaitlistQuery,
  type WaitlistStatus,
} from '@appointly/shared';
import { format, wantedDates } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import { ErrorNotice, TabStrip } from '@/components/appointments';
import { Body, Button, Notice, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

const VIEWS = ['open', 'closed'] as const satisfies readonly WaitlistQuery['view'][];

/**
 * Waitlist (web `WaitlistPanels`): open and closed entries; mark contacted or booked, remove (two taps) or
 * restore. Owner screen, opened from More.
 */
export default function Waitlist() {
  const t = useCopy();
  const theme = useTheme();
  const { businessId } = useActiveBusiness();
  const qc = useQueryClient();
  const [view, setView] = useState<WaitlistQuery['view']>('open');
  const [status, setStatus] = useState('');
  const [armed, setArmed] = useState<string | null>(null);
  const list = useQuery({
    queryKey: queryKeys.waitlist(businessId, view),
    queryFn: ({ signal }) => api.call('waitlist.list', { query: { view }, businessId, signal }),
  });
  const update = useMutation({
    mutationFn: (a: { entry: WaitlistEntry; status: WaitlistStatus }) =>
      api.call('waitlist.update', { params: { id: a.entry.id }, body: { status: a.status }, businessId }),
    onSuccess: async (r) => {
      setArmed(null);
      setStatus(
        format(t.waitlist.saved, { name: r.entry.customer.name, status: t.waitlist.status[r.entry.status] }),
      );
      await qc.invalidateQueries({ queryKey: queryKeys.waitlist(businessId) });
    },
  });
  const set = (entry: WaitlistEntry, s: WaitlistStatus) => {
    setStatus('');
    update.mutate({ entry, status: s });
  };
  const joined = new Intl.DateTimeFormat(intlLocale(t.locale), { dateStyle: 'medium' });
  const items = list.data?.items ?? [];
  const link = (href: string, text: string) => (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(href)}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={{ color: theme.colors['gold-text'], textDecorationLine: 'underline' }}>{text}</Text>
    </Pressable>
  );
  const action = (e: WaitlistEntry, label: string, onPress: () => void, shown = label) => (
    <View style={{ flexGrow: 1 }}>
      <Button
        variant="ghost"
        label={shown}
        accessibilityLabel={
          shown === label ? format(t.waitlist.actionLabel, { action: label, name: e.customer.name }) : shown
        }
        busy={update.isPending && update.variables.entry.id === e.id}
        onPress={onPress}
      />
    </View>
  );

  return (
    <Screen title={t.waitlist.title}>
      <TabStrip
        tabs={VIEWS}
        value={view}
        onChange={(v) => {
          setView(v);
          setStatus('');
          setArmed(null);
        }}
        label={(v) => t.waitlist[v]}
      />
      {status ? <Notice tone="success">{status}</Notice> : null}
      <ErrorNotice
        error={list.error ?? update.error}
        retry={list.error ? () => void list.refetch() : undefined}
      />
      {list.isPending ? (
        <ActivityIndicator />
      ) : items.length === 0 ? (
        <Body>{view === 'open' ? t.waitlist.empty : t.waitlist.emptyClosed}</Body>
      ) : (
        items.map((e) => (
          <View
            key={e.id}
            style={{
              gap: 4,
              padding: 12,
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.card,
            }}
          >
            <Text style={{ color: theme.colors.ink, fontWeight: '700', fontSize: 16 }}>
              {`${e.customer.name} · ${t.waitlist.status[e.status]}`}
            </Text>
            <Text style={{ color: theme.colors['ink-2'] }}>
              {format(t.waitlist.wants, {
                service: e.serviceName ?? t.waitlist.anyService,
                staff: e.staffName ?? t.waitlist.anyone,
              })}
            </Text>
            <Text style={{ color: theme.colors.ink }}>
              {`${wantedDates(e, t)}${e.preferredTime ? ` · ${e.preferredTime}` : ''}`}
            </Text>
            {e.customer.email ? link(`mailto:${e.customer.email}`, e.customer.email) : null}
            {e.customer.phone
              ? link(`tel:${e.customer.phone.replace(/[^\d+]/g, '')}`, e.customer.phone)
              : null}
            <Text style={{ color: theme.colors['ink-3'], fontSize: 12 }}>
              {format(t.waitlist.joined, { date: joined.format(new Date(e.createdAt)) })}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {view === 'open' ? (
                <>
                  {e.status === 'waiting'
                    ? action(e, t.waitlist.contacted, () => {
                        set(e, 'notified');
                      })
                    : null}
                  {action(e, t.waitlist.booked, () => {
                    set(e, 'booked');
                  })}
                  {/* PRD §5.4 two-tap remove: the first tap arms, the second confirms. */}
                  {action(
                    e,
                    t.waitlist.remove,
                    () => {
                      if (armed === e.id) set(e, 'expired');
                      else setArmed(e.id);
                    },
                    armed === e.id ? t.common.tapAgain : t.waitlist.remove,
                  )}
                </>
              ) : (
                action(e, t.waitlist.restore, () => {
                  set(e, 'waiting');
                })
              )}
            </View>
          </View>
        ))
      )}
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
