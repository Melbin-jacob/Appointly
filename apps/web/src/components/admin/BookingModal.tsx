'use client';

import {
  ApiError,
  type Appointment,
  type BookingForm,
  bookingFormSchema,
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
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { eligibleStaff, isSlotError } from '@/lib/booking-form';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';
import { localized } from '@/lib/i18n/resolver';
import { useAppointmentActions } from '@/lib/use-appointment-actions';

import { ApiErrorNotice } from './ApiErrorNotice';

export type BookingModalMode = { kind: 'new' } | { kind: 'edit'; appt: Appointment };

/**
 * New / Edit booking (PRD §5.2): client (search or new), service, team member, date and a time picked from the
 * free times `packages/availability` computes on the server (`GET /availability`; editing frees the booking's
 * own slot). The server re-validates; SLOT_TAKEN / SHOP_CLOSED / STAFF_OFF / OUTSIDE_HOURS land on the time
 * field and the free times reload. Native modal <dialog>: focus trapped, Esc closes, focus returns.
 */
export function BookingModal({
  mode,
  businessId,
  timeZone,
  onClose,
  onSaved,
}: {
  mode: BookingModalMode;
  businessId: string;
  timeZone: string;
  onClose: () => void;
  onSaved: (appt: Appointment, created: boolean) => void;
}) {
  const t = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const title = mode.kind === 'new' ? t.bookingForm.newTitle : t.bookingForm.editTitle;
  const activeServices = (services.data?.items ?? []).filter((s) => s.isActive);
  const activeStaff = (staff.data?.items ?? []).filter((s) => s.isActive);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="booking-title"
      onClose={onClose}
      className="bg-card text-ink rounded-card m-auto max-h-[min(100dvh,56rem)] w-[min(36rem,100vw)] max-w-none p-0 backdrop:bg-black/50 open:flex open:flex-col"
    >
      <div className="border-border flex items-center gap-3 border-b p-4">
        <h2 id="booking-title" className="min-w-0 flex-1 text-2xl">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={t.bookingForm.close}
          className="rounded-control flex size-11 shrink-0 items-center justify-center text-xl hover:bg-black/5"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      {services.error || staff.error ? (
        <div className="p-4">
          <ApiErrorNotice error={services.error ?? staff.error} retry />
        </div>
      ) : !services.data || !staff.data ? (
        <p className="text-ink-3 p-4">{t.common.loading}</p>
      ) : activeServices.length === 0 || activeStaff.length === 0 ? (
        <p className="text-ink-2 p-4">{t.bookingForm.setupFirst}</p>
      ) : (
        <BookingFields
          mode={mode}
          businessId={businessId}
          timeZone={timeZone}
          services={activeServices}
          staff={activeStaff}
          onCancel={() => dialog.current?.close()}
          onSaved={(appt, created) => {
            onSaved(appt, created);
            dialog.current?.close();
          }}
        />
      )}
    </dialog>
  );
}

function BookingFields({
  mode,
  businessId,
  timeZone,
  services,
  staff,
  onCancel,
  onSaved,
}: {
  mode: BookingModalMode;
  businessId: string;
  timeZone: string;
  services: Service[];
  staff: Staff[];
  onCancel: () => void;
  onSaved: (appt: Appointment, created: boolean) => void;
}) {
  const t = useCopy();
  const editing = mode.kind === 'edit' ? mode.appt : null;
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
        // Same spelling as the free-time values (toISOString), so its radio starts checked.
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
  const { register, handleSubmit, setValue, setError, control, formState } = useForm<BookingForm>({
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

  const timeFmt = dateFmt(t.locale, { timeStyle: 'short', timeZone });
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
        onCancel();
        return;
      }
      actions.update.mutate(
        { id: editing.id, patch },
        {
          onSuccess: ({ appointment }) => {
            onSaved(appointment, false);
          },
          onError,
        },
      );
    } else {
      actions.create.mutate(toCreateAppointment(v), {
        onSuccess: ({ appointment }) => {
          onSaved(appointment, true);
        },
        onError,
      });
    }
  });

  const timesLegend = useId();
  return (
    <form
      noValidate
      onSubmit={(e) => {
        void submit(e);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {editing ? (
          <p>
            <span className="text-ink-3 text-sm">{t.bookingForm.client}</span>
            <br />
            <span className="font-semibold [overflow-wrap:anywhere]">{editing.client.name}</span>
          </p>
        ) : (
          <ClientPicker
            businessId={businessId}
            mode={clientMode}
            setMode={(m) => {
              setValue('clientMode', m);
            }}
            onPick={(id) => {
              setValue('customerId', id, { shouldValidate: formState.isSubmitted });
            }}
            error={formState.errors.customerId?.message}
            newClientFields={
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <TextField
                    label={t.bookingForm.name}
                    autoComplete="off"
                    error={formState.errors.name?.message}
                    {...register('name')}
                  />
                </div>
                <TextField
                  label={t.bookingForm.phone}
                  type="tel"
                  autoComplete="off"
                  error={formState.errors.phone?.message}
                  {...register('phone')}
                />
                <TextField
                  label={t.bookingForm.email}
                  type="email"
                  autoComplete="off"
                  error={formState.errors.email?.message}
                  {...register('email')}
                />
              </div>
            }
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label={t.bookingForm.service}
            options={services.map((s) => ({
              value: s.id,
              label: `${s.name} · ${format(t.dashboard.duration, { n: s.durationMins })}`,
            }))}
            {...register('serviceId')}
          />
          {eligible.length > 0 ? (
            <SelectField
              label={t.bookingForm.staff}
              options={staff
                .filter((s) => eligible.includes(s.id))
                .map((s) => ({ value: s.id, label: s.displayName }))}
              {...register('staffId')}
            />
          ) : (
            <p className="text-ink-2 self-end text-sm">{t.bookingForm.noStaff}</p>
          )}
          <TextField
            label={t.bookingForm.date}
            type="date"
            min={editing ? undefined : today}
            error={formState.errors.date?.message}
            {...register('date')}
          />
        </div>

        <fieldset
          aria-describedby={formState.errors.start ? `${timesLegend}-error` : undefined}
          className="flex flex-col gap-2"
        >
          <legend id={timesLegend} className="text-ink-2 mb-1 font-medium">
            {t.bookingForm.time}
          </legend>
          {!ready ? null : times.error ? (
            <ApiErrorNotice error={times.error} retry />
          ) : !times.data ? (
            <p className="text-ink-3 text-sm">{t.bookingForm.loadingTimes}</p>
          ) : times.data.status === 'closed' ? (
            <p className="text-ink-2 text-sm">
              {times.data.note
                ? format(t.bookingForm.closedNote, { note: times.data.note })
                : t.bookingForm.closed}
            </p>
          ) : times.data.status === 'staff_off' ? (
            <p className="text-ink-2 text-sm">{format(t.bookingForm.staffOff, { name: staffName })}</p>
          ) : slots.length === 0 ? (
            <p className="text-ink-2 text-sm">
              {format(t.bookingForm.noTimes, {
                n: (service?.durationMins ?? 0) + (service?.bufferMins ?? 0),
                name: staffName,
              })}
            </p>
          ) : (
            <div className="grid max-h-60 grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2 overflow-y-auto p-0.5">
              {slots.map((s) => (
                <label
                  key={s.start}
                  className="rounded-control border-border has-[:checked]:border-gold has-[:checked]:bg-gold-lt has-[:focus-visible]:ring-gold-ring flex min-h-11 cursor-pointer flex-col justify-center border px-3 py-1 text-sm has-[:focus-visible]:ring-2"
                >
                  <input type="radio" value={s.start} className="sr-only" {...register('start')} />
                  <span className="font-semibold">{timeFmt.format(new Date(s.start))}</span>
                  {s.afterBooking ? (
                    <span className="text-ink-3 text-xs">{t.bookingForm.rightAfter}</span>
                  ) : null}
                </label>
              ))}
            </div>
          )}
          {formState.errors.start?.message ? (
            <p id={`${timesLegend}-error`} role="alert" className="text-rose text-sm">
              {formState.errors.start.message}
            </p>
          ) : null}
        </fieldset>

        <TextField label={t.bookingForm.note} maxLength={1000} {...register('note')} />
        <ApiErrorNotice error={failure} />
      </div>
      <div className="border-border flex flex-wrap justify-end gap-2 border-t p-4">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t.bookingForm.cancel}
        </Button>
        <Button type="submit" disabled={saving}>
          {editing ? t.bookingForm.saveEdit : t.bookingForm.save}
        </Button>
      </div>
    </form>
  );
}

/** Existing client (search by name, email or phone) or a new one. */
function ClientPicker({
  businessId,
  mode,
  setMode,
  onPick,
  error,
  newClientFields,
}: {
  businessId: string;
  mode: BookingForm['clientMode'];
  setMode: (m: BookingForm['clientMode']) => void;
  onPick: (id: string) => void;
  error: string | undefined;
  newClientFields: ReactNode;
}) {
  const t = useCopy();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const term = q.trim();
  const results = useQuery({
    queryKey: queryKeys.clients(businessId, { q: term, limit: 6 }),
    enabled: mode === 'existing' && !picked && term.length > 0,
    queryFn: ({ signal }) => api.call('clients.list', { query: { q: term, limit: 6 }, businessId, signal }),
  });
  const group = useId();

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-ink-2 mb-1 font-medium">{t.bookingForm.client}</legend>
      <div role="radiogroup" aria-label={t.bookingForm.client} className="flex flex-wrap gap-2">
        {(['existing', 'new'] as const).map((m) => (
          <label
            key={m}
            className="rounded-control border-border has-[:checked]:border-gold has-[:checked]:bg-gold-lt has-[:focus-visible]:ring-gold-ring flex min-h-11 cursor-pointer items-center border px-3 has-[:focus-visible]:ring-2"
          >
            <input
              type="radio"
              name={`${group}-mode`}
              className="sr-only"
              checked={mode === m}
              onChange={() => {
                setMode(m);
              }}
            />
            {m === 'existing' ? t.bookingForm.existing : t.bookingForm.newClient}
          </label>
        ))}
      </div>
      {mode === 'new' ? (
        newClientFields
      ) : picked ? (
        <p className="flex flex-wrap items-center gap-3">
          <span className="font-semibold [overflow-wrap:anywhere]">✓ {picked.name}</span>
          <button
            type="button"
            className="min-h-11 underline underline-offset-4"
            onClick={() => {
              setPicked(null);
              onPick('');
            }}
          >
            {t.bookingForm.change}
          </button>
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <TextField
            label={t.bookingForm.search}
            hint={t.bookingForm.searchHint}
            type="search"
            autoComplete="off"
            value={q}
            error={error}
            onChange={(e) => {
              setQ(e.target.value);
            }}
          />
          <ApiErrorNotice error={results.error} />
          {results.data ? (
            results.data.items.length === 0 ? (
              <p className="text-ink-3 text-sm">{t.bookingForm.noMatches}</p>
            ) : (
              <ul className="border-border rounded-control divide-border divide-y border">
                {results.data.items.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="hover:bg-paper flex min-h-11 w-full flex-col px-3 py-2 text-start"
                      onClick={() => {
                        setPicked({ id: c.id, name: c.name });
                        onPick(c.id);
                      }}
                    >
                      <span className="font-semibold [overflow-wrap:anywhere]">{c.name}</span>
                      {c.phone || c.email ? (
                        <span className="text-ink-3 text-sm [overflow-wrap:anywhere]">
                          {[c.phone, c.email].filter(Boolean).join(' · ')}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      )}
    </fieldset>
  );
}
