import {
  ApiError,
  type Appointment,
  type AppointmentStatus,
  intlLocale,
  type PendingRouting,
} from '@appointly/shared';
import { errorCopy, format, plural } from '@appointly/shared/copy';
import type { NativeTheme } from '@appointly/ui-tokens';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Notice } from '@/components/ui';
import type { Lookups, useAppointmentActions } from '@/hooks/use-business';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

/** An API failure in the screen's language, with Try again when the screen can reload. */
export function ErrorNotice({ error, retry }: { error: unknown; retry?: () => void }) {
  const t = useCopy();
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : 'INTERNAL';
  return (
    <View style={styles.gap}>
      <Notice tone="error">{errorCopy(code, t)}</Notice>
      {retry ? <Button variant="ghost" label={t.common.retry} onPress={retry} /> : null}
    </View>
  );
}

/** Horizontal tab strip (web: role="tablist"); each tab is a 44 pt button announced as selected. */
export function TabStrip<T extends string>({
  tabs,
  value,
  onChange,
  label,
  badge,
}: {
  tabs: readonly T[];
  value: T;
  onChange: (tab: T) => void;
  label: (tab: T) => string;
  badge?: (tab: T) => string | null;
}) {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist">
      <View style={styles.row}>
        {tabs.map((tab) => {
          const on = tab === value;
          const count = badge?.(tab);
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                onChange(tab);
              }}
              style={[styles.tab, { borderBottomColor: on ? theme.colors.gold : 'transparent' }]}
            >
              <Text style={{ color: on ? theme.colors.ink : theme.colors['ink-3'], fontWeight: '700' }}>
                {label(tab)}
                {count ? ` · ${count}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const TONE = (c: NativeTheme['colors']): Record<AppointmentStatus, [string, string]> => ({
  pending: [c['amber-bg'], c.amber],
  accepted: [c['teal-bg'], c.teal],
  completed: [c.paper, c['ink-2']],
  no_show: [c['rose-bg'], c.rose],
  declined: [c.paper, c['ink-3']],
  cancelled: [c.paper, c['ink-3']],
  expired: [c.paper, c['ink-3']],
});

export function StatusPill({ status }: { status: AppointmentStatus }) {
  const t = useCopy();
  const theme = useTheme();
  const [bg, fg] = TONE(theme.colors)[status];
  return (
    <Text style={[styles.pill, { backgroundColor: bg, color: fg, borderRadius: theme.radius.control }]}>
      {t.status[status]}
    </Text>
  );
}

/** One figure on the dashboard. */
export function StatCard({
  label,
  value,
  hint,
  tone = 'ink',
}: {
  label: string;
  value: string;
  hint: string;
  tone?: 'ink' | 'gold' | 'rose';
}) {
  const theme = useTheme();
  const color =
    tone === 'gold' ? theme.colors['gold-text'] : tone === 'rose' ? theme.colors.rose : theme.colors.ink;
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}. ${hint}`}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.card,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.card,
        },
      ]}
    >
      <Text style={{ color: theme.colors['ink-3'], fontSize: 13, fontWeight: '700' }}>{label}</Text>
      <Text style={{ color, fontSize: 26, fontWeight: '700' }}>{value}</Text>
      <Text style={{ color: theme.colors['ink-3'], fontSize: 13 }}>{hint}</Text>
    </View>
  );
}

/**
 * One booking (web `AppointmentRow`): time + length, client with the red badge at ≥ 2 no-shows, service, staff
 * and status, in the business's time zone. `actions` go underneath.
 */
export function AppointmentRow({
  appt,
  timeZone,
  lookups,
  showDate = false,
  onOpen,
  actions,
}: {
  appt: Appointment;
  timeZone: string;
  lookups: Lookups;
  showDate?: boolean;
  /** Makes the client name a button that opens the booking's details. */
  onOpen?: () => void;
  actions?: ReactNode;
}) {
  const t = useCopy();
  const theme = useTheme();
  const loc = intlLocale(t.locale);
  const start = new Date(appt.start);
  const minutes = Math.round((Date.parse(appt.end) - start.getTime()) / 60_000);
  const time = new Intl.DateTimeFormat(loc, { timeStyle: 'short', timeZone }).format(start);
  const day = new Intl.DateTimeFormat(loc, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(start);
  const staff = lookups.staff(appt.staffId);
  const { badge, noShows } = appt.client.reliability;
  const muted = { color: theme.colors['ink-3'], fontSize: 13 };
  return (
    <View style={[styles.item, { borderBottomColor: theme.colors.border }]}>
      <View style={styles.row}>
        <View style={styles.when}>
          {showDate ? <Text style={muted}>{day}</Text> : null}
          <Text style={{ color: theme.colors.ink, fontWeight: '700' }}>{time}</Text>
          <Text style={muted}>{format(t.dashboard.duration, { n: minutes })}</Text>
        </View>
        <View style={styles.flex}>
          {onOpen ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={format(t.appointments.openDetails, { client: appt.client.name })}
              onPress={onOpen}
              style={styles.target}
            >
              <Text style={{ color: theme.colors.ink, fontWeight: '700', textDecorationLine: 'underline' }}>
                {appt.client.name}
              </Text>
            </Pressable>
          ) : (
            <Text style={{ color: theme.colors.ink, fontWeight: '700' }}>{appt.client.name}</Text>
          )}
          {badge === 'red' ? (
            <Text
              style={[styles.pill, { backgroundColor: theme.colors['rose-bg'], color: theme.colors.rose }]}
            >
              ⚠ {plural(t.locale, t.dashboard.riskBadge, noShows)}
            </Text>
          ) : null}
          <Text style={{ color: theme.colors['ink-2'] }}>
            {lookups.serviceName(appt.serviceId) ?? t.dashboard.unknownService}
          </Text>
          <Text style={muted}>{staff?.name ?? t.dashboard.unknownStaff}</Text>
        </View>
        <StatusPill status={appt.status} />
      </View>
      {actions}
    </View>
  );
}

/**
 * Who decides a pending request, from the owner's side (PRD §2.3, D-08; web `PendingDecision`): staff with a
 * login decide their own ("Waiting for X" + "Decide myself"); after 12 h the owner is asked (D-02).
 */
export function PendingDecision({
  appt,
  routing,
  staffName,
  decide,
  note,
  onDecided,
}: {
  appt: Appointment;
  routing: PendingRouting;
  staffName: string;
  decide: ReturnType<typeof useAppointmentActions>['decide'];
  /** Optional message to the client (the details screen has a field for it). */
  note?: string;
  /** Called after the server accepted the decision. */
  onDecided?: (accepted: boolean) => void;
}) {
  const t = useCopy();
  const theme = useTheme();
  const [overriding, setOverriding] = useState(false);
  const mine = decide.variables?.id === appt.id;
  const busy = decide.isPending && mine;
  const failed = decide.isError && mine ? decide.error : null;

  if (routing === 'lapsed')
    return <Text style={{ color: theme.colors['ink-3'] }}>{t.appointments.lapsed}</Text>;
  if (routing === 'waiting' && !overriding) {
    return (
      <View style={styles.gap}>
        <Text style={{ color: theme.colors['ink-2'] }}>
          {format(t.appointments.waitingFor, { name: staffName })}
        </Text>
        <Button
          variant="ghost"
          label={t.appointments.decideMyself}
          onPress={() => {
            setOverriding(true);
          }}
        />
      </View>
    );
  }
  const client = appt.client.name;
  return (
    <View style={styles.gap}>
      {routing === 'escalated' ? (
        <Notice tone="info">{format(t.appointments.escalated, { name: staffName })}</Notice>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={t.appointments.accept}
            accessibilityLabel={format(t.appointments.acceptLabel, { client })}
            busy={busy}
            onPress={() => {
              decide.mutate(
                { id: appt.id, accepted: true, ...(note ? { note } : {}) },
                { onSuccess: () => onDecided?.(true) },
              );
            }}
          />
        </View>
        <View style={styles.flex}>
          <Button
            variant="ghost"
            label={t.appointments.decline}
            accessibilityLabel={format(t.appointments.declineLabel, { client })}
            busy={busy}
            onPress={() => {
              decide.mutate(
                { id: appt.id, accepted: false, ...(note ? { note } : {}) },
                { onSuccess: () => onDecided?.(false) },
              );
            }}
          />
        </View>
      </View>
      <ErrorNotice error={failed} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  target: { minHeight: 44, justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  when: { width: 84 },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: 2 },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 13,
    fontWeight: '700',
    overflow: 'hidden',
  },
  card: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, padding: 12, gap: 4 },
  item: { paddingVertical: 12, borderBottomWidth: 1, gap: 8 },
});
