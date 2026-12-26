'use client';

import { type BusinessHours, businessHoursSchema, SLOT_MINUTES } from '@appointly/shared';
import { minToTimeInput, timeInputToMin } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/SelectField';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

/**
 * Weekly opening hours + slot length (PUT /business/hours). Used by setup and Settings.
 * Weekday 0 = Monday … 6 = Sunday.
 */
export function HoursForm({
  initial,
  submitLabel,
  pending,
  onSubmit,
  aside,
}: {
  initial: BusinessHours;
  submitLabel: string;
  pending: boolean;
  onSubmit: (v: BusinessHours) => void;
  /** Shown beside the submit button (e.g. a "Saved" status). */
  aside?: ReactNode;
}) {
  const t = useCopy();
  const { control, register, handleSubmit, formState } = useForm<BusinessHours>({
    resolver: localized(zodResolver(businessHoursSchema), t),
    defaultValues: { ...initial, weekdays: [...initial.weekdays].sort((a, b) => a.weekday - b.weekday) },
  });
  const days = useWatch({ control, name: 'weekdays' });
  const slot = useWatch({ control, name: 'slotMinutes' });

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        void handleSubmit(onSubmit)(e);
      }}
    >
      <ul className="flex flex-col gap-2">
        {days.map((d, i) => {
          const dayName = t.weekdayNames[d.weekday] ?? '';
          const err = formState.errors.weekdays?.[i];
          const msg = err?.message ?? err?.closeMin?.message ?? err?.openMin?.message ?? err?.root?.message;
          return (
            <li
              key={d.weekday}
              className="rounded-control border-border bg-card flex flex-wrap items-center gap-x-4 gap-y-2 border p-3"
            >
              <label className="flex min-h-11 min-w-36 flex-1 cursor-pointer items-center gap-3 font-medium">
                <input
                  type="checkbox"
                  className="accent-gold size-5"
                  aria-label={format(t.setup.hours.openOn, { day: dayName })}
                  {...register(`weekdays.${i}.isOpen`)}
                />
                <span>{dayName}</span>
              </label>
              {d.isOpen ? (
                <div className="flex flex-wrap items-center gap-2">
                  {(['openMin', 'closeMin'] as const).map((field) => (
                    <Controller
                      key={field}
                      control={control}
                      name={`weekdays.${i}.${field}`}
                      render={({ field: f }) => (
                        <input
                          type="time"
                          step={300}
                          aria-label={`${dayName} ${field === 'openMin' ? t.setup.hours.opens : t.setup.hours.closes}`}
                          value={Number.isNaN(f.value) ? '' : minToTimeInput(f.value)}
                          onChange={(e) => {
                            f.onChange(timeInputToMin(e.target.value));
                          }}
                          onBlur={f.onBlur}
                          aria-invalid={msg ? true : undefined}
                          className="rounded-control border-border bg-paper text-ink aria-invalid:border-rose min-h-11 border px-2"
                        />
                      )}
                    />
                  ))}
                </div>
              ) : (
                <span className="text-ink-3">{t.setup.hours.closed}</span>
              )}
              {msg ? (
                <p role="alert" className="text-rose w-full text-sm">
                  {msg}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="max-w-xs">
        <SelectField
          label={t.setup.hours.slotLength}
          hint={format(t.setup.hours.slotHint, { n: slot })}
          options={SLOT_MINUTES.map((n) => ({ value: n, label: format(t.setup.hours.slotOption, { n }) }))}
          {...register('slotMinutes', { valueAsNumber: true })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? t.common.loading : submitLabel}
        </Button>
        {aside}
      </div>
    </form>
  );
}
