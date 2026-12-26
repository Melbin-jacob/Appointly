import {
  queryKeys,
  type Service,
  type ServiceFormOutput,
  serviceFormSchema,
  type ServiceFormValues,
  type Staff,
  toServiceInput,
} from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Choices, Field, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { localized } from '@/lib/i18n';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240];
const BUFFERS = [0, 5, 10, 15, 30];
/** The presets, plus the current value when it isn't one of them (set by an older form). */
const withCurrent = (list: readonly number[], current: number | undefined) =>
  current === undefined || list.includes(current) ? [...list] : [...list, current].sort((a, b) => a - b);

/** Add / edit a service (web `ServiceFormModal`): name, icon, category, duration, clean-up, price, who can do it. */
export default function ServiceFormScreen() {
  const t = useCopy();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { businessId } = useActiveBusiness();
  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const service = id ? services.data?.items.find((s) => s.id === id) : undefined;
  const error = services.error ?? staff.error;

  return (
    <Screen
      title={service ? format(t.services.form.editTitle, { name: service.name }) : t.services.form.addTitle}
    >
      {error ? (
        <ErrorNotice error={error} retry={() => void Promise.all([services.refetch(), staff.refetch()])} />
      ) : !services.data || !staff.data ? (
        <ActivityIndicator />
      ) : (
        <ServiceFields
          businessId={businessId}
          team={staff.data.items.filter((s) => s.isActive)}
          {...(service ? { service } : {})}
        />
      )}
      <Button
        variant="ghost"
        label={t.services.form.cancel}
        onPress={() => {
          router.back();
        }}
      />
    </Screen>
  );
}

function ServiceFields({
  businessId,
  team,
  service,
}: {
  businessId: string;
  team: Staff[];
  service?: Service;
}) {
  const t = useCopy();
  const theme = useTheme();
  const qc = useQueryClient();
  const { control, handleSubmit, formState } = useForm<ServiceFormValues, unknown, ServiceFormOutput>({
    resolver: localized(zodResolver(serviceFormSchema), t),
    defaultValues: {
      name: service?.name ?? '',
      description: service?.description ?? '',
      durationMins: service?.durationMins ?? 30,
      bufferMins: service?.bufferMins ?? 0,
      price: service?.price === null || service?.price === undefined ? '' : service.price.toFixed(2),
      category: service?.category ?? '',
      icon: service?.icon ?? '',
      staffMode: service?.staffMode ?? 'any',
      // Only people who can still be assigned; removed members drop off on save.
      staffIds: (service?.staffIds ?? []).filter((sid) => team.some((s) => s.id === sid)),
    },
  });
  const errors = formState.errors;
  const staffMode = useWatch({ control, name: 'staffMode' });
  const save = useMutation({
    mutationFn: async (v: ServiceFormOutput) => {
      const body = toServiceInput(v);
      if (service) await api.call('services.update', { params: { id: service.id }, body, businessId });
      else await api.call('services.create', { body, businessId });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.services(businessId) });
      router.back();
    },
  });

  const text = (
    name: 'name' | 'icon' | 'category' | 'price' | 'description',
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
          error={errors[name]?.message}
          {...extra}
        />
      )}
    />
  );

  return (
    <View style={{ gap: 16 }}>
      {text('name', t.services.form.name, { placeholder: t.services.form.namePlaceholder })}
      {text('icon', t.services.form.icon, { hint: t.services.form.iconHint })}
      {text('category', t.services.form.category, { placeholder: t.services.form.categoryPlaceholder })}
      <Controller
        control={control}
        name="durationMins"
        render={({ field }) => (
          <Choices
            label={t.services.form.duration}
            options={withCurrent(DURATIONS, service?.durationMins).map((n) => ({
              value: String(n),
              label: format(t.services.form.durationOption, { n }),
            }))}
            value={String(field.value)}
            onChange={(v) => {
              field.onChange(Number(v));
            }}
            error={errors.durationMins?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="bufferMins"
        render={({ field }) => (
          <Choices
            label={t.services.form.buffer}
            options={withCurrent(BUFFERS, service?.bufferMins).map((n) => ({
              value: String(n),
              label: n === 0 ? t.services.form.bufferNone : format(t.services.form.bufferOption, { n }),
            }))}
            value={String(field.value)}
            onChange={(v) => {
              field.onChange(Number(v));
            }}
            error={errors.bufferMins?.message}
          />
        )}
      />
      {text('price', t.services.form.price, { hint: t.services.form.priceHint, keyboardType: 'decimal-pad' })}
      {text('description', t.services.form.description, { multiline: true, maxLength: 1000 })}

      <Controller
        control={control}
        name="staffMode"
        render={({ field }) => (
          <Choices
            label={t.services.form.staffLegend}
            options={[
              { value: 'any', label: t.services.form.staffAny },
              { value: 'selected', label: t.services.form.staffSelected },
            ]}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      {staffMode === 'selected' ? (
        team.length === 0 ? (
          <Body>{t.services.form.noTeam}</Body>
        ) : (
          <Controller
            control={control}
            name="staffIds"
            render={({ field }) => (
              <View>
                {team.map((s) => {
                  const on = field.value.includes(s.id);
                  return (
                    <Pressable
                      key={s.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      onPress={() => {
                        field.onChange(on ? field.value.filter((x) => x !== s.id) : [...field.value, s.id]);
                      }}
                      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                    >
                      <Text style={{ color: theme.colors.ink, fontSize: 18 }}>{on ? '☑' : '☐'}</Text>
                      <Text style={{ color: theme.colors.ink, flex: 1 }}>{s.displayName}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          />
        )
      ) : null}
      {errors.staffIds?.message ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.rose }}>
          {errors.staffIds.message}
        </Text>
      ) : null}

      <ErrorNotice error={save.error} />
      <Button
        label={t.services.form.save}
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
