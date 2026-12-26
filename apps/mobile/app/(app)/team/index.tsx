import { hoursSummary, intlLocale, type Invite, queryKeys, type Staff } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { InviteLink } from '@/components/invite-link';
import { Body, Button, Notice, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

/**
 * Staff (web `StaffPanels`, PRD §2.3): team list, add / edit, invites (resend, revoke), two-tap remove access.
 * Owner screen, opened from More.
 */
export default function Team() {
  const t = useCopy();
  const theme = useTheme();
  const { businessId, staffId, timezone } = useActiveBusiness();
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [armed, setArmed] = useState<string | null>(null);
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const invites = useQuery({
    queryKey: queryKeys.invites(businessId),
    queryFn: ({ signal }) => api.call('invites.list', { businessId, signal }),
  });
  const remove = useMutation({
    mutationFn: (s: Staff) => api.call('staff.remove', { params: { id: s.id }, businessId }),
    onSuccess: async () => {
      setArmed(null);
      setStatus(t.staff.removed);
      // Removing a member reassigns/cancels their future work server-side: refresh what shows it.
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.staff(businessId) }),
        qc.invalidateQueries({ queryKey: queryKeys.appointments(businessId) }),
      ]);
    },
  });

  const all = staff.data?.items ?? [];
  const active = all.filter((s) => s.isActive);
  const former = all.filter((s) => !s.isActive);
  const pending = (invites.data?.items ?? []).filter((i) => i.status === 'pending');
  const card = {
    gap: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.card,
    backgroundColor: theme.colors.card,
  };
  const heading = (text: string) => (
    <Text accessibilityRole="header" style={{ color: theme.colors.ink, fontSize: 18, fontWeight: '700' }}>
      {text}
    </Text>
  );

  return (
    <Screen title={t.staff.title}>
      <Body>
        {`${plural(t.locale, t.staff.summaryActive, active.length)} · ${plural(t.locale, t.staff.summaryInvited, pending.length)}`}
      </Body>
      <Button
        label={t.staff.invite}
        onPress={() => {
          router.push('/team/invite');
        }}
      />
      <Button
        variant="ghost"
        label={t.staff.add}
        onPress={() => {
          router.push('/team/form');
        }}
      />
      <Button
        variant="ghost"
        label={t.portal.preview.open}
        onPress={() => {
          router.push('/team/preview');
        }}
      />
      {status ? <Notice tone="success">{status}</Notice> : null}
      <ErrorNotice error={staff.error ?? invites.error ?? remove.error} />

      {heading(t.staff.teamLabel)}
      {staff.isPending ? (
        <ActivityIndicator />
      ) : (
        active.map((s) => (
          <View key={s.id} style={card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: s.color ?? theme.colors.gold,
                }}
              />
              <Text style={{ color: theme.colors.ink, fontWeight: '700', fontSize: 16, flex: 1 }}>
                {s.role ? `${s.displayName} · ${s.role}` : s.displayName}
              </Text>
            </View>
            <Text style={{ color: theme.colors['ink-3'] }}>
              {hoursSummary(s.schedule, t.locale) ?? t.staff.hoursShop}
            </Text>
            <Text style={{ color: s.hasLogin ? theme.colors.teal : theme.colors['ink-3'] }}>
              {s.hasLogin ? t.staff.activeChip : t.staff.listedChip}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  variant="ghost"
                  label={t.staff.edit}
                  accessibilityLabel={format(t.staff.editLabel, { name: s.displayName })}
                  onPress={() => {
                    setStatus('');
                    router.push({ pathname: '/team/form', params: { id: s.id } });
                  }}
                />
              </View>
              {s.id === staffId ? null : (
                <View style={{ flex: 1 }}>
                  {/* PRD §5.4 two-tap remove: the first tap arms, the second confirms. */}
                  <Button
                    variant="ghost"
                    label={armed === s.id ? t.common.tapAgain : t.staff.removeAccess}
                    accessibilityLabel={
                      armed === s.id
                        ? t.common.tapAgain
                        : format(t.staff.removeLabel, { name: s.displayName })
                    }
                    busy={remove.isPending && remove.variables.id === s.id}
                    onPress={() => {
                      if (armed === s.id) remove.mutate(s);
                      else setArmed(s.id);
                    }}
                  />
                </View>
              )}
            </View>
          </View>
        ))
      )}

      {heading(t.staff.invitesLabel)}
      {invites.isPending ? (
        <ActivityIndicator />
      ) : pending.length === 0 ? (
        <Body>{t.staff.empty}</Body>
      ) : (
        pending.map((i) => <InviteRow key={i.id} invite={i} timeZone={timezone} onStatus={setStatus} />)
      )}

      {former.length > 0 ? (
        <>
          {heading(t.staff.formerLabel)}
          <Body>
            {former.map((s) => (s.role ? `${s.displayName} · ${s.role}` : s.displayName)).join('\n')}
          </Body>
        </>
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

function InviteRow({
  invite,
  timeZone,
  onStatus,
}: {
  invite: Invite;
  timeZone: string;
  onStatus: (s: string) => void;
}) {
  const t = useCopy();
  const theme = useTheme();
  const { businessId } = useActiveBusiness();
  const qc = useQueryClient();
  const invitesKey = queryKeys.invites(businessId);
  const resend = useMutation({
    mutationFn: () => api.call('invites.resend', { params: { id: invite.id }, businessId }),
    onSuccess: () => {
      onStatus(format(t.staff.resent, { name: invite.name }));
      return qc.invalidateQueries({ queryKey: invitesKey });
    },
  });
  const revoke = useMutation({
    mutationFn: () => api.call('invites.revoke', { params: { id: invite.id }, businessId }),
    onSuccess: () => {
      onStatus(t.staff.revoked);
      return qc.invalidateQueries({ queryKey: invitesKey });
    },
  });
  const expires = new Intl.DateTimeFormat(intlLocale(t.locale), { dateStyle: 'medium', timeZone }).format(
    new Date(invite.expiresAt),
  );
  const busy = resend.isPending || revoke.isPending;

  return (
    <View
      style={{
        gap: 6,
        padding: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.card,
      }}
    >
      <Text style={{ color: theme.colors.ink, fontWeight: '700' }}>
        {invite.role ? `${invite.name} · ${invite.role}` : invite.name}
      </Text>
      <Text style={{ color: theme.colors['ink-3'] }}>{invite.email}</Text>
      <Text style={{ color: theme.colors['ink-2'] }}>
        {`${t.staff.invitePending} · ${format(t.staff.inviteExpires, { date: expires })}`}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            variant="ghost"
            label={t.staff.resend}
            accessibilityLabel={format(t.staff.resendLabel, { name: invite.name })}
            busy={busy}
            onPress={() => {
              resend.mutate();
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            variant="ghost"
            label={t.staff.revoke}
            accessibilityLabel={format(t.staff.revokeLabel, { name: invite.name })}
            busy={busy}
            onPress={() => {
              revoke.mutate();
            }}
          />
        </View>
      </View>
      {resend.data ? <InviteLink link={resend.data.link} name={invite.name} email={invite.email} /> : null}
      <ErrorNotice error={resend.error ?? revoke.error} />
    </View>
  );
}
