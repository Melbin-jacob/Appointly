'use client';

import {
  type StaffHours,
  staffHoursSchema,
  type TimeOff,
  type TimeOffForm,
  timeOffFormSchema,
  toCreateTimeOff,
} from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';

import { usePortalQuery, usePortalWrite } from './PortalContext';
import { WeekdayHoursFields } from './WeekdayHoursFields';

const dayFmt = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });
/** "YYYY-MM-DD" calendar date → "Mar 12, 2027" (not an instant: formatted in UTC). */
function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayFmt.format(new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1)));
}
const rangeLabel = (t: Pick<TimeOff, 'fromDay' | 'toDay'>) =>
  t.fromDay === t.toDay ? dayLabel(t.fromDay) : `${dayLabel(t.fromDay)} – ${dayLabel(t.toDay)}`;

export function HoursTab() {
  const hours = usePortalQuery('hours', (s) => s.hours);
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="hours-title" className="flex flex-col gap-3">
        <div>
          <h2 id="hours-title" className="text-2xl">
            {en.portal.hours.title}
          </h2>
          <p className="text-ink-2">{en.portal.hours.intro}</p>
        </div>
        <ApiErrorNotice error={hours.error} onRetry={() => void hours.refetch()} />
        {hours.data ? <WeekForm initial={hours.data} /> : <p className="text-ink-3">{en.common.loading}</p>}
      </section>
      <TimeOffSection />
    </div>
  );
}

/** The staff member's weekly hours (0 = Monday … 6 = Sunday). */
function WeekForm({ initial }: { initial: StaffHours }) {
  const form = useForm<StaffHours>({
    resolver: zodResolver(staffHoursSchema),
    defaultValues: { weekdays: [...initial.weekdays].sort((a, b) => a.weekday - b.weekday) },
  });
  const save = usePortalWrite(
    'hours',
    (s, v: StaffHours) => s.setHours(v),
    () => en.portal.hours.saved,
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
            {save.isPending ? en.common.loading : en.portal.hours.save}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

function TimeOffSection() {
  const list = usePortalQuery('timeOff', (s) => s.timeOff);
  const form = useForm<TimeOffForm>({
    resolver: zodResolver(timeOffFormSchema),
    defaultValues: { fromDay: '', toDay: '', reason: '' },
  });
  const errors = form.formState.errors;
  const add = usePortalWrite(
    'timeOff',
    (s, v: TimeOffForm) => s.addTimeOff(toCreateTimeOff(v)),
    () => en.portal.timeOff.added,
  );
  const remove = usePortalWrite(
    'timeOff',
    (s, id: string) => s.deleteTimeOff(id),
    () => en.portal.timeOff.removed,
  );
  const items = list.data ?? [];

  return (
    <section aria-labelledby="timeoff-title" className="flex flex-col gap-3">
      <div>
        <h2 id="timeoff-title" className="text-2xl">
          {en.portal.timeOff.title}
        </h2>
        <p className="text-ink-2">{en.portal.timeOff.intro}</p>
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
            label={en.portal.timeOff.from}
            type="date"
            error={errors.fromDay?.message}
            {...form.register('fromDay')}
          />
          <TextField
            label={en.portal.timeOff.to}
            type="date"
            error={errors.toDay?.message}
            {...form.register('toDay')}
          />
          <TextField
            label={en.portal.timeOff.reason}
            error={errors.reason?.message}
            {...form.register('reason')}
          />
        </div>
        <ApiErrorNotice error={add.error} />
        <div>
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? en.common.loading : en.portal.timeOff.add}
          </Button>
        </div>
      </form>
      <ApiErrorNotice
        error={list.error ?? remove.error}
        onRetry={list.error ? () => void list.refetch() : undefined}
      />
      {list.isPending ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-ink-3">{en.portal.timeOff.empty}</p>
      ) : (
        <ul aria-label={en.portal.timeOff.listLabel} className="flex flex-col gap-2">
          {items.map((t) => (
            <li key={t.id} className="rounded-control border-border flex items-center gap-3 border px-3 py-2">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="font-semibold">{rangeLabel(t)}</span>
                {t.reason ? <span className="text-ink-3"> · {t.reason}</span> : null}
              </span>
              <button
                type="button"
                aria-label={format(en.portal.timeOff.remove, { range: rangeLabel(t) })}
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(t.id);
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
