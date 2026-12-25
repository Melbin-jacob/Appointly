'use client';

import type { Locale } from '@appointly/shared';
import {
  type StaffHours,
  staffHoursSchema,
  type TimeOff,
  type TimeOffForm,
  timeOffFormSchema,
  toCreateTimeOff,
} from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';
import { localized } from '@/lib/i18n/resolver';

import { usePortalQuery, usePortalWrite } from './PortalContext';
import { WeekdayHoursFields } from './WeekdayHoursFields';

/** "YYYY-MM-DD" calendar date → "Mar 12, 2027" (not an instant: formatted in UTC). */
function dayLabel(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  return dateFmt(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1)),
  );
}
const rangeLabel = (off: Pick<TimeOff, 'fromDay' | 'toDay'>, locale: Locale) =>
  off.fromDay === off.toDay
    ? dayLabel(off.fromDay, locale)
    : `${dayLabel(off.fromDay, locale)} – ${dayLabel(off.toDay, locale)}`;

export function HoursTab() {
  const t = useCopy();
  const hours = usePortalQuery('hours', (s) => s.hours);
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="hours-title" className="flex flex-col gap-3">
        <div>
          <h2 id="hours-title" className="text-2xl">
            {t.portal.hours.title}
          </h2>
          <p className="text-ink-2">{t.portal.hours.intro}</p>
        </div>
        <ApiErrorNotice error={hours.error} retry />
        {hours.data ? <WeekForm initial={hours.data} /> : <p className="text-ink-3">{t.common.loading}</p>}
      </section>
      <TimeOffSection />
    </div>
  );
}

/** The staff member's weekly hours (0 = Monday … 6 = Sunday). */
function WeekForm({ initial }: { initial: StaffHours }) {
  const t = useCopy();
  const form = useForm<StaffHours>({
    resolver: localized(zodResolver(staffHoursSchema), t),
    defaultValues: { weekdays: [...initial.weekdays].sort((a, b) => a.weekday - b.weekday) },
  });
  const save = usePortalWrite(
    'hours',
    (s, v: StaffHours) => s.setHours(v),
    () => t.portal.hours.saved,
  );
  return (
    <FormProvider {...form}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void form.handleSubmit((v) => {
            save.mutate(v);
          })(e);
        }}
      >
        <WeekdayHoursFields />
        <ApiErrorNotice error={save.error} />
        <div>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t.common.loading : t.portal.hours.save}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

function TimeOffSection() {
  const t = useCopy();
  const list = usePortalQuery('timeOff', (s) => s.timeOff);
  const form = useForm<TimeOffForm>({
    resolver: localized(zodResolver(timeOffFormSchema), t),
    defaultValues: { fromDay: '', toDay: '', reason: '' },
  });
  const errors = form.formState.errors;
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
    <section aria-labelledby="timeoff-title" className="flex flex-col gap-3">
      <div>
        <h2 id="timeoff-title" className="text-2xl">
          {t.portal.timeOff.title}
        </h2>
        <p className="text-ink-2">{t.portal.timeOff.intro}</p>
      </div>
      <form
        noValidate
        onSubmit={(e) => {
          void form.handleSubmit((v) => {
            add.mutate(v, {
              onSuccess: () => {
                form.reset();
              },
            });
          })(e);
        }}
        className="bg-paper rounded-control flex flex-col gap-3 p-3"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            label={t.portal.timeOff.from}
            type="date"
            error={errors.fromDay?.message}
            {...form.register('fromDay')}
          />
          <TextField
            label={t.portal.timeOff.to}
            type="date"
            error={errors.toDay?.message}
            {...form.register('toDay')}
          />
          <TextField
            label={t.portal.timeOff.reason}
            error={errors.reason?.message}
            {...form.register('reason')}
          />
        </div>
        <ApiErrorNotice error={add.error} />
        <div>
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? t.common.loading : t.portal.timeOff.add}
          </Button>
        </div>
      </form>
      <ApiErrorNotice error={list.error ?? remove.error} retry={Boolean(list.error)} />
      {list.isPending ? (
        <p className="text-ink-3">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-ink-3">{t.portal.timeOff.empty}</p>
      ) : (
        <ul aria-label={t.portal.timeOff.listLabel} className="flex flex-col gap-2">
          {items.map((off) => (
            <li
              key={off.id}
              className="rounded-control border-border flex items-center gap-3 border px-3 py-2"
            >
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="font-semibold">{rangeLabel(off, t.locale)}</span>
                {off.reason ? <span className="text-ink-3"> · {off.reason}</span> : null}
              </span>
              <button
                type="button"
                aria-label={format(t.portal.timeOff.remove, { range: rangeLabel(off, t.locale) })}
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(off.id);
                }}
                className="rounded-control text-ink-3 hover:bg-rose-bg hover:text-rose flex size-11 shrink-0 items-center justify-center"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
