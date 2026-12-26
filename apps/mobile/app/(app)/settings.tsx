import {
  BRAND,
  type BusinessHours,
  businessHoursSchema,
  type BusinessProfile,
  type BusinessProfileFormOutput,
  businessProfileFormSchema,
  type BusinessProfileFormValues,
  type CancellationPolicy,
  intlLocale,
  MAX_SPECIAL_DAYS,
  minToTimeInput,
  parseMin,
  type PolicyForm,
  policyFormSchema,
  queryKeys,
  SLOT_MINUTES,
  type SpecialDayForm,
  specialDayFormSchema,
  toBusinessUpdate,
  toCancellationPolicy,
  toSpecialDay,
  zonedParts,
} from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import {
  type Control,
  Controller,
  type FieldPath,
  type FieldValues,
  useForm,
  useWatch,
} from 'react-hook-form';
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Choices, Field, Notice, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { localized } from '@/lib/i18n';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

/**
 * Settings (web `SettingsPanels`): business profile, weekly hours and slot length, special days, cancellation
 * policy, SMS status. Each section saves on its own. Owner screen, opened from More.
 * shortcut: no logo upload (needs an image picker) and times are typed (09:00 or 9:00 AM) rather than picked;
 * the web has both.
 */
export default function Settings() {
  const t = useCopy();
  const { businessId } = useActiveBusiness();
  const business = useQuery({
    queryKey: queryKeys.business(businessId),
    queryFn: ({ signal }) => api.call('business.get', { businessId, signal }),
  });
  return (
    <Screen title={t.settings.title}>
      <Section title={t.settings.profile.title}>
        <ErrorNotice error={business.error} retry={() => void business.refetch()} />
        {business.data ? (
          <ProfileForm businessId={businessId} business={business.data.business} />
        ) : business.isPending ? (
          <ActivityIndicator />
        ) : null}
      </Section>
      <HoursSection businessId={businessId} />
      <SpecialDaysSection businessId={businessId} />
      <PolicySection businessId={businessId} currency={business.data?.business.currency ?? 'CAD'} />
      <Section title={t.settings.sms.title}>
        {business.data ? (
          <Body>{business.data.business.smsEnabled ? t.settings.sms.on : t.settings.sms.off}</Body>
        ) : null}
        <Body>{format(t.settings.sms.addOn, { email: BRAND.emails.support })}</Body>
      </Section>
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

function Section({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        gap: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.card,
      }}
    >
      <Text accessibilityRole="header" style={{ color: theme.colors.ink, fontSize: 20, fontWeight: '700' }}>
        {title}
      </Text>
      {intro ? <Body>{intro}</Body> : null}
      {children}
    </View>
  );
}

/** A text field bound to a form field (strings only). */
function TextInputField<F extends FieldValues>({
  control,
  name,
  label,
  error,
  ...extra
}: { control: Control<F>; name: FieldPath<F>; label: string; error?: string | undefined } & Partial<
  Parameters<typeof Field>[0]
>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field
          label={label}
          value={field.value ?? ''}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={error}
          {...extra}
        />
      )}
    />
  );
}

/** Minutes from midnight typed as "09:00" or "9:00 AM"; unreadable text becomes NaN so the schema reports it. */
function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (min: number) => void;
}) {
  const [text, setText] = useState(() => (Number.isNaN(value) ? '' : minToTimeInput(value)));
  return (
    <View style={{ flex: 1 }}>
      <Field
        label={label}
        value={text}
        placeholder="09:00"
        autoCapitalize="characters"
        autoCorrect={false}
        onChangeText={(v) => {
          setText(v);
          onChange(parseMin(v) ?? Number.NaN);
        }}
      />
    </View>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => {
        onChange(!value);
      }}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <Switch value={value} onValueChange={onChange} importantForAccessibility="no" />
      <Text style={{ color: theme.colors.ink, flex: 1 }}>{label}</Text>
    </Pressable>
  );
}

function Saved({ show }: { show: boolean }) {
  const t = useCopy();
  return show ? <Notice tone="success">{t.settings.saved}</Notice> : null;
}

function ProfileForm({ businessId, business }: { businessId: string; business: BusinessProfile }) {
  const t = useCopy();
  const qc = useQueryClient();
  const { control, handleSubmit, formState, reset } = useForm<
    BusinessProfileFormValues,
    unknown,
    BusinessProfileFormOutput
  >({
    resolver: localized(zodResolver(businessProfileFormSchema), t),
    defaultValues: {
      name: business.name,
      address: business.address,
      phone: business.phone ?? '',
      description: business.description ?? '',
      googleMapsLink: business.googleMapsLink ?? '',
      showPricingTab: business.showPricingTab,
      pricingInfo: business.pricingInfo ?? '',
      timezone: business.timezone,
    },
  });
  const e = formState.errors;
  const showPricing = useWatch({ control, name: 'showPricingTab' });
  const save = useMutation({
    mutationFn: (v: BusinessProfileFormOutput) =>
      api.call('business.update', { body: toBusinessUpdate(v), businessId }),
    onSuccess: async (_, v) => {
      reset(v);
      // Name and time zone also come from /me (the active business): refresh both.
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.business(businessId) }),
        qc.invalidateQueries({ queryKey: queryKeys.me() }),
      ]);
    },
  });
  return (
    <>
      <TextInputField control={control} name="name" label={t.settings.profile.name} error={e.name?.message} />
      <TextInputField
        control={control}
        name="phone"
        label={t.settings.profile.phone}
        keyboardType="phone-pad"
        error={e.phone?.message}
      />
      <TextInputField
        control={control}
        name="address"
        label={t.settings.profile.address}
        error={e.address?.message}
      />
      <TextInputField
        control={control}
        name="googleMapsLink"
        label={t.settings.profile.maps}
        placeholder={t.settings.profile.mapsPlaceholder}
        keyboardType="url"
        autoCapitalize="none"
        error={e.googleMapsLink?.message}
      />
      <TextInputField
        control={control}
        name="description"
        label={t.settings.profile.description}
        multiline
        error={e.description?.message}
      />
      <TextInputField
        control={control}
        name="timezone"
        label={t.settings.profile.timezone}
        hint={t.settings.profile.timezoneHint}
        autoCapitalize="none"
        autoCorrect={false}
        error={e.timezone?.message}
      />
      <Controller
        control={control}
        name="showPricingTab"
        render={({ field }) => (
          <SwitchRow label={t.settings.profile.showPricing} value={field.value} onChange={field.onChange} />
        )}
      />
      {showPricing ? (
        <TextInputField
          control={control}
          name="pricingInfo"
          label={t.settings.profile.pricingInfo}
          multiline
          error={e.pricingInfo?.message}
        />
      ) : null}
      <ErrorNotice error={save.error} />
      <Button
        label={t.settings.profile.save}
        busy={save.isPending}
        onPress={() =>
          void handleSubmit((v) => {
            save.mutate(v);
          })()
        }
      />
      <Saved show={save.isSuccess && !formState.isDirty} />
    </>
  );
}

function HoursSection({ businessId }: { businessId: string }) {
  const t = useCopy();
  const qc = useQueryClient();
  const hours = useQuery({
    queryKey: queryKeys.businessHours(businessId),
    queryFn: ({ signal }) => api.call('business.getHours', { businessId, signal }),
  });
  const save = useMutation({
    mutationFn: (body: BusinessHours) => api.call('business.setHours', { body, businessId }),
    // Hours change free times and the calendar grid (both under `appointments`).
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.businessHours(businessId) }),
        qc.invalidateQueries({ queryKey: queryKeys.appointments(businessId) }),
      ]),
  });
  return (
    <Section title={t.settings.hours.title} intro={t.settings.hours.intro}>
      <ErrorNotice error={hours.error ?? save.error} />
      {hours.data ? (
        <HoursForm
          initial={hours.data}
          pending={save.isPending}
          saved={save.isSuccess}
          onSubmit={(v) => {
            save.mutate(v);
          }}
        />
      ) : hours.isPending ? (
        <ActivityIndicator />
      ) : null}
    </Section>
  );
}

/** Weekly hours (web `HoursForm`): a switch per weekday (0 = Monday), opening and closing time, slot length. */
function HoursForm({
  initial,
  pending,
  saved,
  onSubmit,
}: {
  initial: BusinessHours;
  pending: boolean;
  saved: boolean;
  onSubmit: (v: BusinessHours) => void;
}) {
  const t = useCopy();
  const theme = useTheme();
  const { control, handleSubmit, formState } = useForm<BusinessHours>({
    resolver: localized(zodResolver(businessHoursSchema), t),
    defaultValues: { ...initial, weekdays: [...initial.weekdays].sort((a, b) => a.weekday - b.weekday) },
  });
  const days = useWatch({ control, name: 'weekdays' });
  const slot = useWatch({ control, name: 'slotMinutes' });
  return (
    <>
      {days.map((d, i) => {
        const dayName = t.weekdayNames[d.weekday] ?? '';
        const err = formState.errors.weekdays?.[i];
        const msg = err?.message ?? err?.closeMin?.message ?? err?.openMin?.message ?? err?.root?.message;
        return (
          <View
            key={d.weekday}
            style={{ gap: 4, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: 8 }}
          >
            <Controller
              control={control}
              name={`weekdays.${i}.isOpen`}
              render={({ field }) => (
                <SwitchRow
                  label={format(t.setup.hours.openOn, { day: dayName })}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            {d.isOpen ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['openMin', 'closeMin'] as const).map((name) => (
                  <Controller
                    key={name}
                    control={control}
                    name={`weekdays.${i}.${name}`}
                    render={({ field }) => (
                      <TimeField
                        label={`${dayName} ${name === 'openMin' ? t.setup.hours.opens : t.setup.hours.closes}`}
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                ))}
              </View>
            ) : (
              <Body>{t.setup.hours.closed}</Body>
            )}
            {msg ? (
              <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.rose }}>
                {msg}
              </Text>
            ) : null}
          </View>
        );
      })}
      <Controller
        control={control}
        name="slotMinutes"
        render={({ field }) => (
          <Choices
            label={t.setup.hours.slotLength}
            options={SLOT_MINUTES.map((n) => ({
              value: String(n),
              label: format(t.setup.hours.slotOption, { n }),
            }))}
            value={String(field.value)}
            onChange={(v) => {
              field.onChange(Number(v));
            }}
          />
        )}
      />
      <Body>{format(t.setup.hours.slotHint, { n: slot })}</Body>
      <Button label={t.settings.hours.save} busy={pending} onPress={() => void handleSubmit(onSubmit)()} />
      <Saved show={saved && !formState.isDirty} />
    </>
  );
}

function SpecialDaysSection({ businessId }: { businessId: string }) {
  const t = useCopy();
  const theme = useTheme();
  const { timezone } = useActiveBusiness();
  const qc = useQueryClient();
  const key = queryKeys.specialDays(businessId);
  const [today] = useState(() => zonedParts(new Date(), timezone).date);
  const days = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.call('business.listSpecialDays', { businessId, signal }),
  });
  // Special days change free times and the calendar grid (both under `appointments`).
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: key }),
      qc.invalidateQueries({ queryKey: queryKeys.appointments(businessId) }),
    ]);
  const remove = useMutation({
    mutationFn: (day: string) => api.call('business.deleteSpecialDay', { params: { day }, businessId }),
    onSettled: refresh,
  });
  const items = days.data?.items ?? [];
  const loc = intlLocale(t.locale);
  const dayFmt = new Intl.DateTimeFormat(loc, { dateStyle: 'full', timeZone: 'UTC' });
  const minFmt = new Intl.DateTimeFormat(loc, { timeStyle: 'short', timeZone: 'UTC' });
  const minLabel = (m: number) => minFmt.format(new Date(Date.UTC(2000, 0, 1, 0, m)));

  return (
    <Section title={t.settings.special.title} intro={t.settings.special.intro}>
      <ErrorNotice error={days.error ?? remove.error} />
      <SpecialDayFields
        businessId={businessId}
        today={today}
        atLimit={items.length >= MAX_SPECIAL_DAYS}
        onSaved={refresh}
      />
      {days.isPending ? (
        <ActivityIndicator />
      ) : items.length === 0 ? (
        <Body>{t.settings.special.empty}</Body>
      ) : (
        items.map((d) => {
          const label = dayFmt.format(new Date(`${d.day}T12:00:00Z`));
          const hours =
            d.isClosed || d.openMin === null || d.closeMin === null
              ? t.settings.special.closedRow
              : format(t.settings.special.hoursRow, {
                  open: minLabel(d.openMin),
                  close: minLabel(d.closeMin),
                });
          return (
            <View
              key={d.day}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderTopWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Text
                style={{
                  flex: 1,
                  color: d.day < today ? theme.colors['ink-3'] : theme.colors.ink,
                  paddingVertical: 8,
                }}
              >
                {[label, hours, d.note, d.day < today ? t.settings.special.past : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={format(t.settings.special.remove, { day: label })}
                disabled={remove.isPending}
                onPress={() => {
                  remove.mutate(d.day);
                }}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: theme.colors['ink-3'], fontSize: 18 }}>✕</Text>
              </Pressable>
            </View>
          );
        })
      )}
    </Section>
  );
}

function SpecialDayFields({
  businessId,
  today,
  atLimit,
  onSaved,
}: {
  businessId: string;
  today: string;
  atLimit: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const t = useCopy();
  const theme = useTheme();
  const { control, handleSubmit, formState, reset } = useForm<SpecialDayForm>({
    resolver: localized(zodResolver(specialDayFormSchema), t),
    defaultValues: { day: '', isClosed: true, openMin: 9 * 60, closeMin: 17 * 60, note: '' },
  });
  const e = formState.errors;
  const isClosed = useWatch({ control, name: 'isClosed' });
  const save = useMutation({
    mutationFn: (v: SpecialDayForm) =>
      api.call('business.upsertSpecialDay', { body: toSpecialDay(v), businessId }),
    onSuccess: async () => {
      reset();
      await onSaved();
    },
  });
  const timeError = e.closeMin?.message ?? e.openMin?.message;
  return (
    <View
      style={{ gap: 8, padding: 10, borderRadius: theme.radius.control, backgroundColor: theme.colors.paper }}
    >
      <TextInputField
        control={control}
        name="day"
        label={t.settings.special.day}
        placeholder={today}
        keyboardType="numbers-and-punctuation"
        error={e.day?.message}
      />
      <TextInputField
        control={control}
        name="note"
        label={t.settings.special.note}
        placeholder={t.settings.special.notePlaceholder}
        error={e.note?.message}
      />
      <Controller
        control={control}
        name="isClosed"
        render={({ field }) => (
          <SwitchRow label={t.settings.special.closed} value={field.value} onChange={field.onChange} />
        )}
      />
      {isClosed ? null : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['openMin', 'closeMin'] as const).map((name) => (
            <Controller
              key={name}
              control={control}
              name={name}
              render={({ field }) => (
                <TimeField
                  label={name === 'openMin' ? t.settings.special.opens : t.settings.special.closes}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          ))}
        </View>
      )}
      {timeError ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.rose }}>
          {timeError}
        </Text>
      ) : null}
      {atLimit ? <Body>{plural(t.locale, t.settings.special.limit, MAX_SPECIAL_DAYS)}</Body> : null}
      <ErrorNotice error={save.error} />
      <Button
        label={t.settings.special.add}
        busy={save.isPending}
        onPress={() => {
          if (!atLimit)
            void handleSubmit((v) => {
              save.mutate(v);
            })();
        }}
      />
      <Saved show={save.isSuccess && !formState.isDirty} />
    </View>
  );
}

function PolicySection({ businessId, currency }: { businessId: string; currency: string }) {
  const t = useCopy();
  const policy = useQuery({
    queryKey: queryKeys.cancellationPolicy(businessId),
    queryFn: ({ signal }) => api.call('business.getCancellationPolicy', { businessId, signal }),
  });
  return (
    <Section title={t.settings.policy.title} intro={t.settings.policy.intro}>
      <ErrorNotice error={policy.error} retry={() => void policy.refetch()} />
      {policy.data ? (
        <PolicyFields businessId={businessId} current={policy.data.policy} currency={currency} />
      ) : policy.isPending ? (
        <ActivityIndicator />
      ) : null}
    </Section>
  );
}

function PolicyFields({
  businessId,
  current,
  currency,
}: {
  businessId: string;
  current: CancellationPolicy;
  currency: string;
}) {
  const t = useCopy();
  const qc = useQueryClient();
  const { control, handleSubmit, formState, reset } = useForm<PolicyForm>({
    resolver: localized(zodResolver(policyFormSchema), t),
    defaultValues: {
      hoursNotice: current.hoursNotice,
      feeType: current.feeType,
      feeAmount: current.feeAmount === null ? '' : String(current.feeAmount),
      policyText: current.policyText ?? '',
    },
  });
  const e = formState.errors;
  const feeType = useWatch({ control, name: 'feeType' });
  const save = useMutation({
    mutationFn: (v: PolicyForm) =>
      api.call('business.setCancellationPolicy', { body: toCancellationPolicy(v, current), businessId }),
    onSuccess: (_, v) => {
      reset(v);
      return qc.invalidateQueries({ queryKey: queryKeys.cancellationPolicy(businessId) });
    },
  });
  return (
    <>
      <Controller
        control={control}
        name="hoursNotice"
        render={({ field }) => (
          <Field
            label={t.settings.policy.hoursNotice}
            keyboardType="number-pad"
            value={Number.isNaN(field.value) ? '' : String(field.value)}
            // An empty or non-numeric entry becomes NaN, which the schema reports.
            onChangeText={(v) => {
              field.onChange(/^\d+$/.test(v) ? Number(v) : Number.NaN);
            }}
            onBlur={field.onBlur}
            error={e.hoursNotice?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="feeType"
        render={({ field }) => (
          <Choices
            label={t.settings.policy.feeType}
            options={[
              { value: 'none', label: t.settings.policy.feeNone },
              { value: 'fixed', label: t.settings.policy.feeFixed },
              { value: 'percentage', label: t.settings.policy.feePercentage },
            ]}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      {feeType === 'none' ? null : (
        <>
          <TextInputField
            control={control}
            name="feeAmount"
            label={t.settings.policy.feeAmount}
            keyboardType="decimal-pad"
            hint={
              feeType === 'fixed'
                ? format(t.settings.policy.feeAmountHintFixed, { currency })
                : t.settings.policy.feeAmountHintPercentage
            }
            error={e.feeAmount?.message}
          />
          <Body>{format(t.settings.policy.feeNote, { product: BRAND.name })}</Body>
        </>
      )}
      <TextInputField
        control={control}
        name="policyText"
        label={t.settings.policy.policyText}
        multiline
        error={e.policyText?.message}
      />
      <ErrorNotice error={save.error} />
      <Button
        label={t.settings.policy.save}
        busy={save.isPending}
        onPress={() =>
          void handleSubmit((v) => {
            save.mutate(v);
          })()
        }
      />
      <Saved show={save.isSuccess && !formState.isDirty} />
    </>
  );
}
