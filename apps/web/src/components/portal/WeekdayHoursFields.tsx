'use client';

import type { StaffDayHours } from '@appointly/shared';
import { minToTimeInput, timeInputToMin } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { Controller, useFormContext, useWatch } from 'react-hook-form';

import { useCopy } from '@/lib/i18n/client';

/** Any form with a `weekdays` array of staff day hours (portal Hours tab, join screen). */
export interface WeekdaysShape {
  weekdays: StaffDayHours[];
}

/**
 * Per-day working toggle + start/end (0 = Monday … 6 = Sunday). Render inside a react-hook-form
 * `FormProvider` whose values include `weekdays` sorted Monday first.
 */
export function WeekdayHoursFields() {
  const t = useCopy();
  const { control, register, formState } = useFormContext<WeekdaysShape>();
  const days = useWatch({ control, name: 'weekdays' });
  return (
    <ul className="flex flex-col gap-2">
      {days.map((d, i) => {
        const dayName = t.weekdayNames[d.weekday] ?? '';
        const err = formState.errors.weekdays?.[i];
        const msg = err?.message ?? err?.endMin?.message ?? err?.startMin?.message;
        return (
          <li
            key={d.weekday}
            className="rounded-control border-border bg-card flex flex-wrap items-center gap-x-4 gap-y-2 border p-3"
          >
            <label className="flex min-h-11 min-w-36 flex-1 cursor-pointer items-center gap-3 font-medium">
              <input
                type="checkbox"
                className="accent-gold size-5"
                aria-label={format(t.portal.hours.workOn, { day: dayName })}
                {...register(`weekdays.${i}.isWorking`)}
              />
              <span>{dayName}</span>
            </label>
            {d.isWorking ? (
              <div className="flex flex-wrap items-center gap-2">
                {(['startMin', 'endMin'] as const).map((field) => (
                  <Controller
                    key={field}
                    control={control}
                    name={`weekdays.${i}.${field}`}
                    render={({ field: f }) => (
                      <input
                        type="time"
                        step={300}
                        aria-label={`${dayName} ${field === 'startMin' ? t.portal.hours.starts : t.portal.hours.ends}`}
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
              <span className="text-ink-3">{t.portal.hours.off}</span>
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
  );
}
