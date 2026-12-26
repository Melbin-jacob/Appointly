import {
  intlLocale,
  type Locale,
  type MyProfileFormOutput,
  myProfileFormSchema,
  type MyProfileFormValues,
  type Service,
  type Staff,
  type StaffHours,
  staffHoursSchema,
  type TimeOff,
  type TimeOffForm,
  timeOffFormSchema,
  toCreateTimeOff,
  toMyStaffUpdate,
} from '@appointly/shared';
import { format, serviceMeta } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { SwitchRow, TextInputField, TimeField } from '@/components/form-fields';
import { usePortalQuery, usePortalWrite } from '@/components/portal';
import { Body, Button } from '@/components/ui';
import { localized } from '@/lib/i18n';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

function Heading({ title, intro }: { title: string; intro?: string | undefined }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={{ color: theme.colors.ink, fontSize: 20, fontWeight: '700' }}>
        {title}
      </Text>
      {intro ? <Body>{intro}</Body> : null}
    </View>
  );
}

/** "YYYY-MM-DD" calendar date → "Mar 12, 2027" (not an instant: formatted in UTC). */
const dayLabel = (day: string, locale: Locale) =>
  new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  );
const rangeLabel = (off: Pick<TimeOff, 'fromDay' | 'toDay'>, locale: Locale) =>
  off.fromDay === off.toDay
    ? dayLabel(off.fromDay, locale)
    : `${dayLabel(off.fromDay, locale)} – ${dayLabel(off.toDay, locale)}`;

/**
 * My weekly hours and time off (web `HoursTab`). Times are typed (09:00 or 9:00 AM) and dates as YYYY-MM-DD.
 * shortcut: no time or date picker (none installed); add one with the accessibility pass if staff ask.
 */
export function HoursPanel() {
  const t = useCopy();
  const hours = usePortalQuery('hours', (s) => s.hours);
  return (
    <>
      <Heading title={t.portal.hours.title} intro={t.portal.hours.intro} />
      <ErrorNotice error={hours.error} retry={() => void hours.refetch()} />
      {hours.data ? <WeekForm initial={hours.data} /> : hours.isPending ? <ActivityIndicator /> : null}
      <TimeOffSection />
    </>
  );
}

function WeekForm({ initial }: { initial: StaffHours }) {
  const t = useCopy();
  const theme = useTheme();
  const { control, handleSubmit, formState } = useForm<StaffHours>({
    resolver: localized(zodResolver(staffHoursSchema), t),
    defaultValues: { weekdays: [...initial.weekdays].sort((a, b) => a.weekday - b.weekday) },
  });
  const days = useWatch({ control, name: 'weekdays' });
  const save = usePortalWrite(
    'hours',
    (s, v: StaffHours) => s.setHours(v),
    () => t.portal.hours.saved,
  );
  return (
    <>
      {days.map((d, i) => {
        const dayName = t.weekdayNames[d.weekday] ?? '';
        const err = formState.errors.weekdays?.[i];
        const msg = err?.message ?? err?.endMin?.message ?? err?.startMin?.message;
        return (
          <View
            key={d.weekday}
            style={{ gap: 4, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: 8 }}
          >
            <Controller
              control={control}
              name={`weekdays.${i}.isWorking`}
              render={({ field }) => (
                <SwitchRow
                  label={format(t.portal.hours.workOn, { day: dayName })}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            {d.isWorking ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['startMin', 'endMin'] as const).map((name) => (
                  <Controller
                    key={name}
                    control={control}
                    name={`weekdays.${i}.${name}`}
                    render={({ field }) => (
                      <TimeField
                        label={`${dayName} ${name === 'startMin' ? t.portal.hours.starts : t.portal.hours.ends}`}
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                ))}
              </View>
            ) : (
              <Body>{t.portal.hours.off}</Body>
            )}
            {msg ? (
              <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.rose }}>
                {msg}
              </Text>
            ) : null}
          </View>
        );
      })}
      <ErrorNotice error={save.error} />
      <Button
        label={t.portal.hours.save}
        busy={save.isPending}
        onPress={() =>
          void handleSubmit((v) => {
            save.mutate(v);
          })()
        }
      />
    </>
  );
}

function TimeOffSection() {
  const t = useCopy();
  const theme = useTheme();
  const list = usePortalQuery('timeOff', (s) => s.timeOff);
  const { control, handleSubmit, formState, reset } = useForm<TimeOffForm>({
    resolver: localized(zodResolver(timeOffFormSchema), t),
    defaultValues: { fromDay: '', toDay: '', reason: '' },
  });
  const e = formState.errors;
  const add = usePortalWrite(
    'timeOff',
    (s, v: TimeOffForm) => s.addTimeOff(toCreateTimeOff(v)),
    () => t.portal.timeOff.added,
  );
  const remove = usePortalWrite(
    'timeOff',
    (s, id: string) => s.deleteTimeOff(id),
    () => t.portal.timeOff.removed,
  );
  const items = list.data ?? [];
  return (
    <>
      <Heading title={t.portal.timeOff.title} intro={t.portal.timeOff.intro} />
      <View
        style={{
          gap: 8,
          padding: 10,
          borderRadius: theme.radius.control,
          backgroundColor: theme.colors.paper,
        }}
      >
        <TextInputField
          control={control}
          name="fromDay"
          label={t.portal.timeOff.from}
          placeholder="2027-01-31"
          keyboardType="numbers-and-punctuation"
          error={e.fromDay?.message}
        />
        <TextInputField
          control={control}
          name="toDay"
          label={t.portal.timeOff.to}
          placeholder="2027-02-02"
          keyboardType="numbers-and-punctuation"
          error={e.toDay?.message}
        />
        <TextInputField
          control={control}
          name="reason"
          label={t.portal.timeOff.reason}
          error={e.reason?.message}
        />
        <ErrorNotice error={add.error} />
        <Button
          label={t.portal.timeOff.add}
          busy={add.isPending}
          onPress={() =>
            void handleSubmit((v) => {
              add.mutate(v, {
                onSuccess: () => {
                  reset();
                },
              });
            })()
          }
        />
      </View>
      <ErrorNotice error={list.error ?? remove.error} />
      {list.isPending ? (
        <ActivityIndicator />
      ) : items.length === 0 ? (
        <Body>{t.portal.timeOff.empty}</Body>
      ) : (
        items.map((off) => {
          const range = rangeLabel(off, t.locale);
          return (
            <View
              key={off.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderTopWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Text style={{ flex: 1, color: theme.colors.ink, paddingVertical: 8 }}>
                {off.reason ? `${range} · ${off.reason}` : range}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={format(t.portal.timeOff.remove, { range })}
                disabled={remove.isPending}
                onPress={() => {
                  remove.mutate(off.id);
                }}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: theme.colors['ink-3'], fontSize: 18 }}>✕</Text>
              </Pressable>
            </View>
          );
        })
      )}
    </>
  );
}

/**
 * "Services I offer" (web `ServicesTab`). Only services the owner limited to selected staff are a choice; an
 * "Any team member" service shows ticked and locked (its stored link is kept as is).
 */
export function ServicesPanel() {
  const t = useCopy();
  const me = usePortalQuery('me', (s) => s.me);
  const services = usePortalQuery('services', (s) => s.services);
  return (
    <>
      <Heading title={t.portal.services.title} intro={t.portal.services.intro} />
      <ErrorNotice
        error={me.error ?? services.error}
        retry={() => void Promise.all([me.refetch(), services.refetch()])}
      />
      {me.data && services.data ? (
        <ServicesForm me={me.data} services={services.data.filter((s) => s.isActive)} />
      ) : (
        <ActivityIndicator />
      )}
    </>
  );
}

function ServicesForm({ me, services }: { me: Staff; services: Service[] }) {
  const t = useCopy();
  const theme = useTheme();
  const choosable = services.filter((s) => s.staffMode === 'selected');
  const [ids, setIds] = useState(() => me.serviceIds.filter((id) => choosable.some((s) => s.id === id)));
  const save = usePortalWrite(
    'services',
    (s, v: string[]) => s.setServices(v),
    () => t.portal.services.saved,
  );
  if (services.length === 0) return <Body>{t.portal.services.empty}</Body>;
  // Links to services outside the choice (any-staff, or removed) are kept untouched.
  const kept = me.serviceIds.filter((id) => !choosable.some((s) => s.id === id));
  return (
    <>
      {services.map((s) => {
        const locked = s.staffMode === 'any';
        const on = locked || ids.includes(s.id);
        return (
          <Pressable
            key={s.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: locked }}
            disabled={locked}
            onPress={() => {
              setIds(on ? ids.filter((x) => x !== s.id) : [...ids, s.id]);
            }}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}
          >
            <Text style={{ color: locked ? theme.colors['ink-3'] : theme.colors.ink, fontSize: 18 }}>
              {on ? '☑' : '☐'}
            </Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.colors.ink }}>
                <Text style={{ fontWeight: '700' }}>{s.name}</Text>
                {` · ${serviceMeta(s, t)}`}
              </Text>
              {locked ? (
                <Text style={{ color: theme.colors['ink-3'] }}>{t.portal.services.everyone}</Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
      <ErrorNotice error={save.error} />
      <Button
        label={t.portal.services.save}
        busy={save.isPending}
        onPress={() => {
          save.mutate([...kept, ...ids]);
        }}
      />
    </>
  );
}

/**
 * My profile (web `ProfileTab`): name, role, contact and bio.
 * shortcut: no photo change on mobile (needs an image picker); staff change their photo on the web.
 */
export function ProfilePanel({ email }: { email: string | null }) {
  const t = useCopy();
  const me = usePortalQuery('me', (s) => s.me);
  return (
    <>
      <Heading
        title={t.portal.profile.title}
        intro={email ? format(t.portal.profile.signedInAs, { email }) : undefined}
      />
      <ErrorNotice error={me.error} retry={() => void me.refetch()} />
      {me.data ? <ProfileForm me={me.data} /> : <ActivityIndicator />}
    </>
  );
}

function ProfileForm({ me }: { me: Staff }) {
  const t = useCopy();
  const { control, handleSubmit, formState } = useForm<MyProfileFormValues, unknown, MyProfileFormOutput>({
    resolver: localized(zodResolver(myProfileFormSchema), t),
    defaultValues: {
      displayName: me.displayName,
      role: me.role ?? '',
      email: me.email ?? '',
      phone: me.phone ?? '',
      bio: me.bio ?? '',
    },
  });
  const e = formState.errors;
  const save = usePortalWrite(
    'me',
    (s, v: MyProfileFormOutput) => s.updateMe(toMyStaffUpdate(v)),
    () => t.portal.profile.saved,
  );
  return (
    <>
      <TextInputField
        control={control}
        name="displayName"
        label={t.staff.form.name}
        error={e.displayName?.message}
      />
      <TextInputField control={control} name="role" label={t.staff.form.role} error={e.role?.message} />
      <TextInputField
        control={control}
        name="email"
        label={t.staff.form.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        error={e.email?.message}
      />
      <TextInputField
        control={control}
        name="phone"
        label={t.staff.form.phone}
        keyboardType="phone-pad"
        error={e.phone?.message}
      />
      <TextInputField
        control={control}
        name="bio"
        label={t.staff.form.bio}
        multiline
        error={e.bio?.message}
      />
      <ErrorNotice error={save.error} />
      <Button
        label={t.portal.profile.save}
        busy={save.isPending}
        onPress={() =>
          void handleSubmit((v) => {
            save.mutate(v);
          })()
        }
      />
    </>
  );
}
