import {
  queryKeys,
  type Staff,
  type StaffFormOutput,
  staffFormSchema,
  type StaffFormValues,
  toStaffUpdate,
} from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { light } from '@appointly/ui-tokens';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Field, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { localized } from '@/lib/i18n';
import { useCopy } from '@/providers/locale';

/**
 * Add / edit a team member (web `StaffFormModal`, PRD §2.3). Add creates a listed member (no login); edit covers
 * profile and calendar colour. `?id=` edits.
 * shortcut: colour is a hex field and there is no photo upload (both need new pickers); the web has both.
 */
export default function StaffFormScreen() {
  const t = useCopy();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { businessId } = useActiveBusiness();
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const member = id ? staff.data?.items.find((s) => s.id === id) : undefined;
  return (
    <Screen
      title={member ? format(t.staff.form.editTitle, { name: member.displayName }) : t.staff.form.addTitle}
    >
      {staff.error ? (
        <ErrorNotice error={staff.error} retry={() => void staff.refetch()} />
      ) : !staff.data ? (
        <ActivityIndicator />
      ) : (
        <StaffFields businessId={businessId} {...(member ? { staff: member } : {})} />
      )}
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

function StaffFields({ businessId, staff }: { businessId: string; staff?: Staff }) {
  const t = useCopy();
  const qc = useQueryClient();
  const { control, handleSubmit, formState } = useForm<StaffFormValues, unknown, StaffFormOutput>({
    resolver: localized(zodResolver(staffFormSchema), t),
    defaultValues: {
      displayName: staff?.displayName ?? '',
      role: staff?.role ?? '',
      email: staff?.email ?? '',
      phone: staff?.phone ?? '',
      bio: staff?.bio ?? '',
      color: staff?.color ?? light.gold,
    },
  });
  const color = useWatch({ control, name: 'color' });
  const save = useMutation({
    mutationFn: async (v: StaffFormOutput) => {
      if (staff) {
        await api.call('staff.update', { params: { id: staff.id }, body: toStaffUpdate(v), businessId });
      } else {
        await api.call('staff.create', {
          body: { displayName: v.displayName, role: v.role, color: v.color },
          businessId,
        });
      }
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.staff(businessId) });
      router.back();
    },
  });

  const text = (
    name: keyof StaffFormValues,
    label: string,
    extra: Partial<Parameters<typeof Field>[0]> = {},
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field
          label={label}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={formState.errors[name]?.message}
          {...extra}
        />
      )}
    />
  );

  return (
    <View style={{ gap: 16 }}>
      {staff ? null : <Body>{t.staff.form.addHint}</Body>}
      {text('displayName', t.staff.form.name, { placeholder: t.staff.inviteModal.namePlaceholder })}
      {text('role', t.staff.form.role, { placeholder: t.staff.inviteModal.rolePlaceholder })}
      {staff ? (
        <>
          {text('email', t.staff.form.email, {
            keyboardType: 'email-address',
            autoCapitalize: 'none',
            autoCorrect: false,
          })}
          {text('phone', t.staff.form.phone, { keyboardType: 'phone-pad' })}
          {text('bio', t.staff.form.bio, { multiline: true })}
        </>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1 }}>
          {text('color', t.staff.form.color, { autoCapitalize: 'none', autoCorrect: false, maxLength: 7 })}
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            marginBottom: formState.errors.color ? 28 : 2,
            backgroundColor: /^#[0-9a-fA-F]{6}$/.test(color) ? color : 'transparent',
          }}
        />
      </View>
      <ErrorNotice error={save.error} />
      <Button
        label={t.staff.form.save}
        busy={save.isPending}
        onPress={() =>
          void handleSubmit((v) => {
            save.mutate(v);
          })()
        }
      />
    </View>
  );
}
