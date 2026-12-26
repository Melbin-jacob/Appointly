import {
  addDaysIso,
  ApiError,
  type Appointment,
  type BookingForm,
  bookingFormSchema,
  eligibleStaff,
  intlLocale,
  isSlotError,
  queryKeys,
  type Service,
  type Staff,
  toCreateAppointment,
  toUpdateAppointment,
  zonedParts,
} from '@appointly/shared';
import { errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Choices, Field, Screen } from '@/components/ui';
import { useActiveBusiness, useAppointment, useAppointmentActions } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { localized } from '@/lib/i18n';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

/** Days offered in the date strip. shortcut: 60 days ahead, no calendar picker; add one if shops book further out. */
const DAY_COUNT = 60;

/**
 * New / Edit booking (web `BookingModal`, PRD §5.2): client (search or new), service, team member, day and a time
 * from the free times the server computes with `packages/availability` (editing frees the booking's own slot).
 * The server re-validates; a taken or closed time lands on the time field and the free times reload.
 * `?id=` edits that booking; without it the screen creates one.
 */
export default function BookingFormScreen() {
  const t = useCopy();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { businessId, timezone } = useActiveBusiness();
  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const existing = useAppointment(businessId, id ?? '', Boolean(id));
  const title = id ? t.bookingForm.editTitle : t.bookingForm.newTitle;
  const activeServices = (services.data?.items ?? []).filter((s) => s.isActive);
  const activeStaff = (staff.data?.items ?? []).filter((s) => s.isActive);
  const error = services.error ?? staff.error ?? existing.error;

  return (
    <Screen title={title}>
      {error ? (
        <ErrorNotice
          error={error}
          retry={() => {
            void services.refetch();
            void staff.refetch();
            if (id) void existing.refetch();
          }}
        />
      ) : !services.data || !staff.data || (id && !existing.data) ? (
        <ActivityIndicator />
      ) : activeServices.length === 0 || activeStaff.length === 0 ? (
        <Body>{t.bookingForm.setupFirst}</Body>
      ) : (
        <BookingFields
          editing={existing.data?.appointment ?? null}
          businessId={businessId}
          timeZone={timezone}
          services={activeServices}
          staff={activeStaff}
        />
      )}
      <Button
        variant="ghost"
        label={t.bookingForm.cancel}
        onPress={() => {
          router.back();
        }}
      />
    </Screen>
  );
}

function BookingFields({
  editing,
  businessId,
  timeZone,
  services,
  staff,
}: {
  editing: Appointment | null;
  businessId: string;
  timeZone: string;
  services: Service[];
  staff: Staff[];
}) {
  const t = useCopy();
  const theme = useTheme();
  const loc = intlLocale(t.locale);
  const [today] = useState(() => zonedParts(new Date(), timeZone).date);
  const [defaults] = useState<BookingForm>(() => {
    if (editing) {
      return {
        clientMode: 'existing',
        customerId: editing.client.id,
        name: '',
        phone: '',
        email: '',
        serviceId: editing.serviceId,
        staffId: editing.staffId,
        date: zonedParts(new Date(editing.start), timeZone).date,
        start: new Date(editing.start).toISOString(),
        note: editing.note ?? '',
      };
    }
    const service = services[0];
    return {
      clientMode: 'existing',
      customerId: '',
      name: '',
      phone: '',
      email: '',
      serviceId: service?.id ?? '',
      staffId: eligibleStaff(service, staff)[0] ?? '',
      date: today,
      start: '',
      note: '',
    };
  });
  const { control, handleSubmit, setValue, setError, formState } = useForm<BookingForm>({
    resolver: localized(zodResolver(bookingFormSchema), t),
    defaultValues: defaults,
  });
  const [clientMode, serviceId, staffId, date, start] = useWatch({
    control,
    name: ['clientMode', 'serviceId', 'staffId', 'date', 'start'],
  });
  const actions = useAppointmentActions(businessId);
  const saving = actions.create.isPending || actions.update.isPending;
  const [failure, setFailure] = useState<unknown>(null);

  const service = services.find((s) => s.id === serviceId);
  const eligible = eligibleStaff(service, staff);
  const staffName = staff.find((s) => s.id === staffId)?.displayName ?? t.dashboard.unknownStaff;
  // A new service may not be offered by the chosen team member: switch to the first who offers it.
  const firstEligible = eligible[0] ?? '';
  const staffOk = eligible.includes(staffId);
  useEffect(() => {
    if (service && !staffOk && staffId !== firstEligible) setValue('staffId', firstEligible);
  }, [service, staffOk, staffId, firstEligible, setValue]);

  const ready = Boolean(service && staffOk && date);
  const times = useQuery({
    queryKey: queryKeys.freeTimes(businessId, { serviceId, staffId, date, ignoreId: editing?.id ?? null }),
    enabled: ready,
    queryFn: ({ signal }) =>
      api.call('availability.get', {
        query: { serviceId, staffId, date, ...(editing ? { ignoreId: editing.id } : {}) },
        businessId,
        signal,
      }),
  });
  const slots = times.data?.slots ?? [];
  // Keep the picked time only while it is still offered (editing starts on the booking's own time).
  useEffect(() => {
    if (start && times.data && !times.data.slots.some((s) => Date.parse(s.start) === Date.parse(start))) {
      setValue('start', '');
    }
  }, [start, times.data, setValue]);

  const firstDay = defaults.date < today ? defaults.date : today;
  const days = Array.from({ length: DAY_COUNT }, (_, i) => addDaysIso(firstDay, i));
  const dayFmt = new Intl.DateTimeFormat(loc, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const timeFmt = new Intl.DateTimeFormat(loc, { timeStyle: 'short', timeZone });

  const submit = handleSubmit((v) => {
    setFailure(null);
    const onError = (err: unknown) => {
      if (err instanceof ApiError && isSlotError(err.code)) {
        setValue('start', '');
        setError('start', { message: errorCopy(err.code, t) });
        void times.refetch();
      } else {
        setFailure(err);
      }
    };
    if (editing) {
      const patch = toUpdateAppointment(v, editing);
      if (!patch) {
        router.back();
        return;
      }
      actions.update.mutate(
        { id: editing.id, patch },
        {
          onSuccess: () => {
            router.back();
          },
          onError,
        },
      );
    } else {
      actions.create.mutate(toCreateAppointment(v), {
        onSuccess: ({ appointment }) => {
          router.replace({ pathname: '/booking/[id]', params: { id: appointment.id, created: '1' } });
        },
        onError,
      });
    }
  });

  return (
    <View style={{ gap: 16 }}>
      {editing ? (
        <View>
          <Body>{t.bookingForm.client}</Body>
          <Text style={{ color: theme.colors.ink, fontWeight: '700', fontSize: 16 }}>
            {editing.client.name}
          </Text>
        </View>
      ) : (
        <>
          <Choices
            label={t.bookingForm.client}
            options={[
              { value: 'existing', label: t.bookingForm.existing },
              { value: 'new', label: t.bookingForm.newClient },
            ]}
            value={clientMode}
            onChange={(m) => {
              setValue('clientMode', m);
            }}
          />
          {clientMode === 'existing' ? (
            <ClientSearch
              businessId={businessId}
              error={formState.errors.customerId?.message}
              onPick={(customerId) => {
                setValue('customerId', customerId, { shouldValidate: formState.isSubmitted });
              }}
            />
          ) : (
            <>
              {(['name', 'phone', 'email'] as const).map((name) => (
                <Controller
                  key={name}
                  control={control}
                  name={name}
                  render={({ field }) => (
                    <Field
                      label={t.bookingForm[name]}
                      value={field.value}
                      onChangeText={field.onChange}
                      onBlur={field.onBlur}
                      autoCorrect={false}
                      autoCapitalize={name === 'name' ? 'words' : 'none'}
                      keyboardType={
                        name === 'phone' ? 'phone-pad' : name === 'email' ? 'email-address' : 'default'
                      }
                      error={formState.errors[name]?.message}
                    />
                  )}
                />
              ))}
            </>
          )}
        </>
      )}

      <Choices
        label={t.bookingForm.service}
        options={services.map((s) => ({
          value: s.id,
          label: s.name,
          hint: format(t.dashboard.duration, { n: s.durationMins }),
        }))}
        value={serviceId}
        onChange={(v) => {
          setValue('serviceId', v);
        }}
      />
      {eligible.length > 0 ? (
        <Choices
          label={t.bookingForm.staff}
          options={staff
            .filter((s) => eligible.includes(s.id))
            .map((s) => ({ value: s.id, label: s.displayName }))}
          value={staffId}
          onChange={(v) => {
            setValue('staffId', v);
          }}
        />
      ) : (
        <Body>{t.bookingForm.noStaff}</Body>
      )}
      <Choices
        scroll
        label={t.bookingForm.date}
        options={days.map((d) => ({ value: d, label: dayFmt.format(new Date(`${d}T12:00:00Z`)) }))}
        value={date}
        onChange={(v) => {
          setValue('date', v);
        }}
        error={formState.errors.date?.message}
      />

      {!ready ? null : times.error ? (
        <ErrorNotice error={times.error} retry={() => void times.refetch()} />
      ) : !times.data ? (
        <Body>{t.bookingForm.loadingTimes}</Body>
      ) : times.data.status === 'closed' ? (
        <Body>
          {times.data.note
            ? format(t.bookingForm.closedNote, { note: times.data.note })
            : t.bookingForm.closed}
        </Body>
      ) : times.data.status === 'staff_off' ? (
        <Body>{format(t.bookingForm.staffOff, { name: staffName })}</Body>
      ) : slots.length === 0 ? (
        <Body>
          {format(t.bookingForm.noTimes, {
            n: (service?.durationMins ?? 0) + (service?.bufferMins ?? 0),
            name: staffName,
          })}
        </Body>
      ) : null}
      <Choices
        label={t.bookingForm.time}
        options={slots.map((s) => ({
          value: s.start,
          label: timeFmt.format(new Date(s.start)),
          hint: s.afterBooking ? t.bookingForm.rightAfter : undefined,
        }))}
        // The booking's own time is spelled like the free times (toISOString) so it starts selected.
        value={slots.find((s) => Date.parse(s.start) === Date.parse(start))?.start ?? ''}
        onChange={(v) => {
          setValue('start', v, { shouldValidate: formState.isSubmitted });
        }}
        error={formState.errors.start?.message}
      />

      <Controller
        control={control}
        name="note"
        render={({ field }) => (
          <Field
            label={t.bookingForm.note}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            maxLength={1000}
            multiline
          />
        )}
      />
      <ErrorNotice error={failure} />
      <Button
        label={editing ? t.bookingForm.saveEdit : t.bookingForm.save}
        busy={saving}
        onPress={() => void submit()}
      />
    </View>
  );
}

/** Existing client: search by name, email or phone, then tap one. */
function ClientSearch({
  businessId,
  error,
  onPick,
}: {
  businessId: string;
  error: string | undefined;
  onPick: (id: string) => void;
}) {
  const t = useCopy();
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const term = q.trim();
  const results = useQuery({
    queryKey: queryKeys.clients(businessId, { q: term, limit: 6 }),
    enabled: !picked && term.length > 0,
    queryFn: ({ signal }) => api.call('clients.list', { query: { q: term, limit: 6 }, businessId, signal }),
  });

  if (picked) {
    return (
      <View style={{ gap: 4 }}>
        <Text style={{ color: theme.colors.ink, fontWeight: '700' }}>✓ {picked.name}</Text>
        <Button
          variant="ghost"
          label={t.bookingForm.change}
          onPress={() => {
            setPicked(null);
            onPick('');
          }}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Field
        label={t.bookingForm.search}
        hint={t.bookingForm.searchHint}
        value={q}
        onChangeText={setQ}
        autoCorrect={false}
        autoCapitalize="none"
        error={error}
      />
      <ErrorNotice error={results.error} />
      {results.data?.items.length === 0 ? <Body>{t.bookingForm.noMatches}</Body> : null}
      {results.data?.items.map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          onPress={() => {
            setPicked({ id: c.id, name: c.name });
            onPick(c.id);
          }}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            paddingVertical: 6,
          }}
        >
          <Text style={{ color: theme.colors.ink, fontWeight: '700' }}>{c.name}</Text>
          {c.phone || c.email ? (
            <Text style={{ color: theme.colors['ink-3'] }}>
              {[c.phone, c.email].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
