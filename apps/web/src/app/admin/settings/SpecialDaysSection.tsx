'use client';

import type { Locale } from '@appointly/shared';
import {
  MAX_SPECIAL_DAYS,
  queryKeys,
  type SpecialDay,
  type SpecialDayForm,
  specialDayFormSchema,
  toSpecialDay,
  zonedParts,
} from '@appointly/shared';
import { minToTimeInput, timeInputToMin } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';
import { localized } from '@/lib/i18n/resolver';

import { SavedNote, SettingsCard } from './SettingsPanels';

/** "YYYY-MM-DD" (a calendar date, not an instant) → "Wednesday, January 1, 2027". */
function dayLabel(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  return dateFmt(locale, { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1)),
  );
}
const minLabel = (min: number, locale: Locale) =>
  dateFmt(locale, { timeStyle: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, 0, min)));

/** PRD §2.1 special days: date, closed or custom hours, note. A special day beats weekday hours. */
export function SpecialDaysSection({ businessId }: { businessId: string }) {
  const t = useCopy();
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

  return (
    <SettingsCard id="special-days" title={t.settings.special.title} intro={t.settings.special.intro}>
      <ApiErrorNotice error={days.error ?? remove.error} retry={Boolean(days.error)} />
      <SpecialDayFormView
        businessId={businessId}
        today={today}
        atLimit={items.length >= MAX_SPECIAL_DAYS}
        onSaved={refresh}
      />
      {days.isPending ? (
        <p className="text-ink-3">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-ink-3">{t.settings.special.empty}</p>
      ) : (
        <ul aria-label={t.settings.special.listLabel} className="flex flex-col gap-2">
          {items.map((d) => (
            <SpecialDayRow
              key={d.day}
              day={d}
              past={d.day < today}
              disabled={remove.isPending}
              onRemove={() => {
                remove.mutate(d.day);
              }}
            />
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

function SpecialDayRow({
  day,
  past,
  disabled,
  onRemove,
}: {
  day: SpecialDay;
  past: boolean;
  disabled: boolean;
  onRemove: () => void;
}) {
  const t = useCopy();
  const label = dayLabel(day.day, t.locale);
  const hours =
    day.isClosed || day.openMin === null || day.closeMin === null
      ? t.settings.special.closedRow
      : format(t.settings.special.hoursRow, {
          open: minLabel(day.openMin, t.locale),
          close: minLabel(day.closeMin, t.locale),
        });
  return (
    <li
      className={`rounded-control border-border flex items-center gap-3 border px-3 py-2 ${past ? 'text-ink-3' : ''}`}
    >
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="font-semibold">{label}</span>
        <span className={day.isClosed ? 'text-rose' : 'text-ink-2'}> · {hours}</span>
        {day.note ? <span className="text-ink-3"> · {day.note}</span> : null}
        {past ? <span className="text-ink-3 text-sm"> · {t.settings.special.past}</span> : null}
      </span>
      <button
        type="button"
        aria-label={format(t.settings.special.remove, { day: label })}
        disabled={disabled}
        onClick={onRemove}
        className="rounded-control text-ink-3 hover:bg-rose-bg hover:text-rose flex size-11 shrink-0 items-center justify-center"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </li>
  );
}

function SpecialDayFormView({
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
  const form = useForm<SpecialDayForm>({
    resolver: localized(zodResolver(specialDayFormSchema), t),
    defaultValues: { day: '', isClosed: true, openMin: 9 * 60, closeMin: 17 * 60, note: '' },
  });
  const errors = form.formState.errors;
  const isClosed = useWatch({ control: form.control, name: 'isClosed' });
  const save = useMutation({
    mutationFn: (v: SpecialDayForm) =>
      api.call('business.upsertSpecialDay', { body: toSpecialDay(v), businessId }),
    onSuccess: async () => {
      form.reset();
      await onSaved();
    },
  });
  const timeError = errors.closeMin?.message ?? errors.openMin?.message;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void form.handleSubmit((v) => {
          save.mutate(v);
        })(e);
      }}
      className="bg-paper rounded-control flex flex-col gap-3 p-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={t.settings.special.day}
          type="date"
          min={today}
          error={errors.day?.message}
          {...form.register('day')}
        />
        <TextField
          label={t.settings.special.note}
          placeholder={t.settings.special.notePlaceholder}
          error={errors.note?.message}
          {...form.register('note')}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="accent-gold size-5" {...form.register('isClosed')} />
        {t.settings.special.closed}
      </label>
      {isClosed ? null : (
        <div className="flex flex-wrap gap-3">
          {(['openMin', 'closeMin'] as const).map((name) => (
            <Controller
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <label className="flex flex-col gap-1">
                  <span className="text-ink-2 font-medium">
                    {name === 'openMin' ? t.settings.special.opens : t.settings.special.closes}
                  </span>
                  <input
                    type="time"
                    step={300}
                    value={Number.isNaN(field.value) ? '' : minToTimeInput(field.value)}
                    onChange={(e) => {
                      field.onChange(timeInputToMin(e.target.value));
                    }}
                    onBlur={field.onBlur}
                    aria-invalid={timeError ? true : undefined}
                    className="rounded-control border-border bg-card text-ink aria-invalid:border-rose min-h-11 border px-2"
                  />
                </label>
              )}
            />
          ))}
          {timeError ? (
            <p role="alert" className="text-rose w-full text-sm">
              {timeError}
            </p>
          ) : null}
        </div>
      )}
      {atLimit ? (
        <p className="text-amber text-sm">{plural(t.locale, t.settings.special.limit, MAX_SPECIAL_DAYS)}</p>
      ) : null}
      <ApiErrorNotice error={save.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={save.isPending || atLimit}>
          {save.isPending ? t.common.loading : t.settings.special.add}
        </Button>
        <SavedNote show={save.isSuccess && !form.formState.isDirty} />
      </div>
    </form>
  );
}
