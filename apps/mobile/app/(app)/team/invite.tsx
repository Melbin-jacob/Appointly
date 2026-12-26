import { type CreateInviteInput, createInviteSchema, queryKeys } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { InviteLink } from '@/components/invite-link';
import { Body, Button, Field, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { localized } from '@/lib/i18n';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

/** "Invite staff member" (web `InviteModal`, PRD §5.4). The server emails the link; the owner can also share it. */
export default function InviteScreen() {
  const t = useCopy();
  const theme = useTheme();
  const { businessId } = useActiveBusiness();
  const qc = useQueryClient();
  const { control, handleSubmit, formState } = useForm<CreateInviteInput>({
    resolver: localized(zodResolver(createInviteSchema), t),
    defaultValues: { name: '', email: '' },
  });
  const invite = useMutation({
    mutationFn: (body: CreateInviteInput) => api.call('invites.create', { body, businessId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.invites(businessId) }),
  });

  if (invite.data) {
    return (
      <Screen title={t.staff.inviteModal.title}>
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: theme.colors.ink, fontSize: 18, fontWeight: '700' }}
        >
          {format(t.staff.inviteModal.ready, { name: invite.variables.name })}
        </Text>
        <Body>{t.staff.inviteModal.readyHint}</Body>
        <InviteLink link={invite.data.link} name={invite.variables.name} email={invite.variables.email} />
        <Button
          label={t.staff.inviteModal.done}
          onPress={() => {
            router.back();
          }}
        />
      </Screen>
    );
  }
  const field = (name: 'name' | 'email' | 'role', label: string, email = false, placeholder?: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f }) => (
        <Field
          label={label}
          value={f.value ?? ''}
          onChangeText={f.onChange}
          onBlur={f.onBlur}
          error={formState.errors[name]?.message}
          {...(placeholder ? { placeholder } : {})}
          {...(email
            ? { keyboardType: 'email-address' as const, autoCapitalize: 'none' as const, autoCorrect: false }
            : {})}
        />
      )}
    />
  );
  return (
    <Screen title={t.staff.inviteModal.title}>
      <Body>{t.staff.inviteModal.hint}</Body>
      {field('name', t.staff.inviteModal.name, false, t.staff.inviteModal.namePlaceholder)}
      {field('email', t.staff.inviteModal.email, true)}
      {field('role', t.staff.inviteModal.role, false, t.staff.inviteModal.rolePlaceholder)}
      <ErrorNotice error={invite.error} />
      <Button
        label={t.staff.inviteModal.cta}
        busy={invite.isPending}
        onPress={() =>
          void handleSubmit((v) => {
            invite.mutate(v);
          })()
        }
      />
      <Button
        variant="ghost"
        label={t.staff.form.cancel}
        onPress={() => {
          router.back();
        }}
      />
    </Screen>
  );
}
