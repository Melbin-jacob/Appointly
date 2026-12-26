import { queryKeys, type Service } from '@appointly/shared';
import { format, serviceMeta, serviceStaffText } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Notice, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

/** Services (web `ServicesPanels`, PRD §2.1): catalogue, add / edit, who can do it, remove (hide) and restore. */
export default function Services() {
  const t = useCopy();
  const theme = useTheme();
  const { businessId } = useActiveBusiness();
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [armed, setArmed] = useState<string | null>(null);
  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.services(businessId) });
  const remove = useMutation({
    mutationFn: (s: Service) => api.call('services.delete', { params: { id: s.id }, businessId }),
    onSuccess: (_, s) => {
      setArmed(null);
      setStatus(format(t.services.removed, { name: s.name }));
      return refresh();
    },
  });
  const restore = useMutation({
    mutationFn: (s: Service) =>
      api.call('services.update', { params: { id: s.id }, body: { isActive: true }, businessId }),
    onSuccess: (_, s) => {
      setStatus(format(t.services.restored, { name: s.name }));
      return refresh();
    },
  });

  const team = (staff.data?.items ?? []).filter((s) => s.isActive);
  const all = services.data?.items ?? [];
  const active = all.filter((s) => s.isActive);
  const hidden = all.filter((s) => !s.isActive);
  const card = {
    gap: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.card,
    backgroundColor: theme.colors.card,
  };

  return (
    <Screen title={t.services.title}>
      <Button
        label={t.services.add}
        onPress={() => {
          router.push('/services/form');
        }}
      />
      {status ? <Notice tone="success">{status}</Notice> : null}
      <ErrorNotice error={services.error ?? staff.error ?? remove.error ?? restore.error} />
      {services.isPending ? (
        <ActivityIndicator />
      ) : active.length === 0 ? (
        <Body>{t.services.empty}</Body>
      ) : (
        active.map((s) => (
          <View key={s.id} style={card}>
            <Text style={{ color: theme.colors.ink, fontWeight: '700', fontSize: 16 }}>
              {`${s.icon ?? '•'}  ${s.name}${s.category ? ` · ${s.category}` : ''}`}
            </Text>
            <Text style={{ color: theme.colors['ink-2'] }}>{serviceMeta(s, t)}</Text>
            <Text style={{ color: theme.colors['ink-3'] }}>{serviceStaffText(s, team, t)}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  variant="ghost"
                  label={t.services.edit}
                  accessibilityLabel={format(t.services.editLabel, { name: s.name })}
                  onPress={() => {
                    setStatus('');
                    router.push({ pathname: '/services/form', params: { id: s.id } });
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                {/* PRD §5.4 two-tap remove: the first tap arms, the second confirms. */}
                <Button
                  variant="ghost"
                  label={armed === s.id ? t.common.tapAgain : t.services.remove}
                  accessibilityLabel={
                    armed === s.id ? t.common.tapAgain : format(t.services.removeLabel, { name: s.name })
                  }
                  busy={remove.isPending && remove.variables.id === s.id}
                  onPress={() => {
                    if (armed === s.id) remove.mutate(s);
                    else setArmed(s.id);
                  }}
                />
              </View>
            </View>
          </View>
        ))
      )}
      {hidden.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text
            accessibilityRole="header"
            style={{ color: theme.colors['ink-2'], fontSize: 18, fontWeight: '700' }}
          >
            {t.services.hiddenLabel}
          </Text>
          <Body>{t.services.hiddenHint}</Body>
          {hidden.map((s) => (
            <View key={s.id} style={[card, { borderStyle: 'dashed' }]}>
              <Text style={{ color: theme.colors['ink-2'] }}>{`${s.name} · ${serviceMeta(s, t)}`}</Text>
              <Button
                variant="ghost"
                label={t.services.restore}
                accessibilityLabel={format(t.services.restoreLabel, { name: s.name })}
                busy={restore.isPending && restore.variables.id === s.id}
                onPress={() => {
                  restore.mutate(s);
                }}
              />
            </View>
          ))}
        </View>
      ) : null}
      <Button
        variant="ghost"
        label={t.services.form.close}
        onPress={() => {
          router.back();
        }}
      />
    </Screen>
  );
}
