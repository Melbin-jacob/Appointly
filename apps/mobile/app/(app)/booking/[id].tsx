import { canCancel, intlLocale, pendingRouting, showUpAction } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorNotice, PendingDecision, StatusPill } from '@/components/appointments';
import { Body, Button, Field, Notice, Screen } from '@/components/ui';
import {
  useActiveBusiness,
  useAppointment,
  useAppointmentActions,
  useBusinessLookups,
} from '@/hooks/use-business';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

function Detail({ label, children }: { label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.detail}>
      <Text style={{ color: theme.colors['ink-3'], fontSize: 14 }}>{label}</Text>
      {typeof children === 'string' ? (
        <Text style={{ color: theme.colors.ink, fontSize: 16 }}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

function Heading({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text accessibilityRole="header" style={{ color: theme.colors.ink, fontSize: 18, fontWeight: '700' }}>
      {children}
    </Text>
  );
}

/**
 * Booking details (web `AppointmentDrawer`): when, service, staff, the client's contact and reliability, notes,
 * and the actions the booking allows: decide (with a message and "Decide myself" routing), record or correct
 * show-up, cancel. Loaded by id, so a push notification can open it too.
 */
export default function BookingDetails() {
  const t = useCopy();
  const theme = useTheme();
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const { businessId, timezone, staffId } = useActiveBusiness();
  const lookups = useBusinessLookups(businessId);
  const q = useAppointment(businessId, id);
  const actions = useAppointmentActions(businessId);
  const [now] = useState(() => Date.now());
  const [note, setNote] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [lateCancel, setLateCancel] = useState(false);
  // Arriving from New booking: say it worked (the client's name is filled in once the booking loads).
  const [done, setDone] = useState<string | null>(created ? t.bookingForm.created : null);

  const close = (
    <Button
      variant="ghost"
      label={t.appointments.drawer.close}
      onPress={() => {
        router.back();
      }}
    />
  );
  if (!q.data) {
    return (
      <Screen title={t.appointments.drawer.decisionTitle}>
        {q.error ? <ErrorNotice error={q.error} retry={() => void q.refetch()} /> : <ActivityIndicator />}
        {close}
      </Screen>
    );
  }

  const appt = q.data.appointment;
  const loc = intlLocale(t.locale);
  const dateTime = new Intl.DateTimeFormat(loc, {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: timezone,
  });
  const minutes = Math.round((Date.parse(appt.end) - Date.parse(appt.start)) / 60_000);
  const st = lookups.staff(appt.staffId);
  const staffName = st?.name ?? t.dashboard.unknownStaff;
  const rel = appt.client.reliability;
  const client = appt.client.name;
  const showUp = showUpAction(appt, now);
  const cancellable = canCancel(appt, now);
  const saved = (message: string) => ({
    onSuccess: () => {
      setDone(message);
      setCancelling(false);
    },
  });
  const link = (href: string, text: string) => (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(href)} style={styles.target}>
      <Text style={{ color: theme.colors['gold-text'], fontSize: 16, textDecorationLine: 'underline' }}>
        {text}
      </Text>
    </Pressable>
  );

  return (
    <Screen title={client}>
      <View style={styles.row}>
        <StatusPill status={appt.status} />
        {rel.badge === 'red' ? (
          <Text style={[styles.pill, { backgroundColor: theme.colors['rose-bg'], color: theme.colors.rose }]}>
            ⚠ {plural(t.locale, t.dashboard.riskBadge, rel.noShows)}
          </Text>
        ) : null}
      </View>
      {done ? <Notice tone="success">{format(done, { client })}</Notice> : null}

      <Detail label={t.appointments.drawer.when}>
        {`${dateTime.format(new Date(appt.start))} · ${format(t.dashboard.duration, { n: minutes })}`}
      </Detail>
      <Detail label={t.appointments.drawer.service}>
        {lookups.serviceName(appt.serviceId) ?? t.dashboard.unknownService}
      </Detail>
      <Detail label={t.appointments.drawer.staff}>{staffName}</Detail>

      <Heading>{t.appointments.drawer.client}</Heading>
      {appt.client.phone ? (
        <Detail label={t.appointments.drawer.phone}>
          {link(`tel:${appt.client.phone}`, appt.client.phone)}
        </Detail>
      ) : null}
      {appt.client.email ? (
        <Detail label={t.appointments.drawer.email}>
          {link(`mailto:${appt.client.email}`, appt.client.email)}
        </Detail>
      ) : null}
      <Body>
        {[
          plural(t.locale, t.clients.visits, rel.total),
          plural(t.locale, t.clients.noShows, rel.noShows),
          plural(t.locale, t.clients.lateCancels, rel.lateCancels),
        ].join(' · ')}
        {rel.lastVisit
          ? ` · ${format(t.appointments.drawer.lastVisit, {
              date: new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeZone: timezone }).format(
                new Date(rel.lastVisit),
              ),
            })}`
          : ''}
      </Body>
      {rel.badge === 'red' ? (
        <Text style={{ color: theme.colors.rose }}>
          {plural(t.locale, t.appointments.drawer.riskHint, rel.noShows)}
        </Text>
      ) : null}

      {appt.note ? <Detail label={t.appointments.drawer.clientNote}>{appt.note}</Detail> : null}
      {appt.decisionNote ? (
        <Detail label={t.appointments.drawer.decisionNote}>{appt.decisionNote}</Detail>
      ) : null}
      {appt.cancelledAt ? (
        <Detail
          label={format(t.appointments.drawer.cancelled, {
            when: dateTime.format(new Date(appt.cancelledAt)),
          })}
        >
          {`${appt.cancelReason ? format(t.appointments.drawer.cancelReason, { reason: appt.cancelReason }) : '—'}${
            appt.lateCancel ? ` · ${t.appointments.drawer.lateCancel}` : ''
          }`}
        </Detail>
      ) : null}

      {appt.status === 'pending' ? (
        <View style={styles.section}>
          <Heading>{t.appointments.drawer.decisionTitle}</Heading>
          {appt.holdExpiresAt ? (
            <Body>
              {format(t.appointments.drawer.holdUntil, {
                when: dateTime.format(new Date(appt.holdExpiresAt)),
              })}
            </Body>
          ) : null}
          <Field label={t.appointments.drawer.note} value={note} maxLength={500} onChangeText={setNote} />
          <PendingDecision
            appt={appt}
            routing={pendingRouting(appt, st, staffId, now)}
            staffName={staffName}
            decide={actions.decide}
            note={note}
            onDecided={(accepted) => {
              setDone(format(accepted ? t.appointments.accepted : t.appointments.declined, { client }));
            }}
          />
        </View>
      ) : null}

      {showUp ? (
        <View style={styles.section}>
          <Heading>
            {showUp === 'ask'
              ? format(t.appointments.showUp.ask, { client })
              : t.appointments.showUp.correctTitle}
          </Heading>
          {showUp === 'ask' ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label={t.appointments.showUp.showed}
                  accessibilityLabel={format(t.appointments.showUp.showedLabel, { client })}
                  busy={actions.showUp.isPending}
                  onPress={() => {
                    actions.showUp.mutate({ id: appt.id, showed: true }, saved(t.appointments.showUp.saved));
                  }}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  variant="ghost"
                  label={t.appointments.showUp.noShow}
                  accessibilityLabel={format(t.appointments.showUp.noShowLabel, { client })}
                  busy={actions.showUp.isPending}
                  onPress={() => {
                    actions.showUp.mutate({ id: appt.id, showed: false }, saved(t.appointments.showUp.saved));
                  }}
                />
              </View>
            </View>
          ) : (
            <Button
              variant="ghost"
              label={
                appt.status === 'no_show' ? t.appointments.showUp.markDone : t.appointments.showUp.markNoShow
              }
              busy={actions.showUp.isPending}
              onPress={() => {
                actions.showUp.mutate(
                  { id: appt.id, showed: appt.status === 'no_show' },
                  saved(t.appointments.showUp.saved),
                );
              }}
            />
          )}
          <ErrorNotice error={actions.showUp.error} />
        </View>
      ) : null}

      {cancellable && !cancelling ? (
        <Button
          variant="ghost"
          label={t.bookingForm.edit}
          onPress={() => {
            setDone(null);
            router.push({ pathname: '/booking/form', params: { id: appt.id } });
          }}
        />
      ) : null}
      {cancellable ? (
        cancelling ? (
          <View
            style={[
              styles.section,
              styles.box,
              { borderColor: theme.colors.border, borderRadius: theme.radius.card },
            ]}
          >
            <Heading>{t.appointments.cancel.title}</Heading>
            <Field
              label={t.appointments.cancel.reason}
              value={reason}
              maxLength={500}
              onChangeText={setReason}
            />
            <View style={[styles.row, styles.target]}>
              <Switch
                value={lateCancel}
                onValueChange={setLateCancel}
                accessibilityLabel={t.appointments.cancel.lateCancel}
              />
              <Text style={[styles.flex, { color: theme.colors.ink }]}>
                {t.appointments.cancel.lateCancel}
              </Text>
            </View>
            <Button
              label={t.appointments.cancel.confirm}
              busy={actions.cancel.isPending}
              onPress={() => {
                actions.cancel.mutate(
                  { id: appt.id, reason, lateCancel },
                  saved(format(t.appointments.cancel.done, { client })),
                );
              }}
            />
            <Button
              variant="ghost"
              label={t.appointments.cancel.back}
              onPress={() => {
                setCancelling(false);
              }}
            />
            <ErrorNotice error={actions.cancel.error} />
          </View>
        ) : (
          <Button
            variant="ghost"
            label={t.appointments.cancel.open}
            onPress={() => {
              setDone(null);
              setCancelling(true);
            }}
          />
        )
      ) : null}
      {close}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  flex: { flex: 1 },
  detail: { gap: 2 },
  section: { gap: 12 },
  box: { borderWidth: 1, padding: 12 },
  target: { minHeight: 44, justifyContent: 'center' },
  pill: { paddingHorizontal: 8, paddingVertical: 2, fontSize: 13, fontWeight: '700', overflow: 'hidden' },
});
