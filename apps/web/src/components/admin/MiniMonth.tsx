'use client';

import type { Locale } from '@appointly/shared';
import { addDaysIso, type CalendarMonthResponse } from '@appointly/shared';
import { plural } from '@appointly/shared/copy';

import { addMonths, monthCells } from '@/lib/calendar-grid';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';

const dateLabel = (locale: Locale) => dateFmt(locale, { dateStyle: 'full', timeZone: 'UTC' });
const monthLabel = (locale: Locale) => dateFmt(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const utc = (date: string) => new Date(`${date}T12:00:00Z`);

/**
 * Mini month calendar (PRD §2.1): Monday first, today marked, days with bookings in bold with a dot, the
 * shown week highlighted. Picking a day shows its week.
 */
export function MiniMonth({
  month,
  setMonth,
  today,
  weekStart,
  counts,
  onPick,
}: {
  month: string;
  setMonth: (m: string) => void;
  today: string;
  weekStart: string;
  counts: CalendarMonthResponse | undefined;
  onPick: (date: string) => void;
}) {
  const t = useCopy();
  const byDate = new Map((counts?.days ?? []).map((d) => [d.date, d.total]));
  const weekEnd = addDaysIso(weekStart, 6);
  const title = monthLabel(t.locale).format(utc(`${month}-01`));

  return (
    <section
      aria-label={t.calendar.month.label}
      className="rounded-card border-border bg-card shadow-card w-full max-w-xs border p-3"
    >
      <div className="mb-2 flex items-center gap-1">
        <button
          type="button"
          aria-label={t.calendar.month.prev}
          onClick={() => {
            setMonth(addMonths(month, -1));
          }}
          className="rounded-control flex size-11 items-center justify-center hover:bg-black/5"
        >
          <span aria-hidden="true" className="rtl:-scale-x-100">
            ‹
          </span>
        </button>
        <h2 aria-live="polite" className="flex-1 text-center text-base font-semibold">
          {title}
        </h2>
        <button
          type="button"
          aria-label={t.calendar.month.next}
          onClick={() => {
            setMonth(addMonths(month, 1));
          }}
          className="rounded-control flex size-11 items-center justify-center hover:bg-black/5"
        >
          <span aria-hidden="true" className="rtl:-scale-x-100">
            ›
          </span>
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-sm">
        {t.calendar.month.weekdays.map((d) => (
          <span key={d} aria-hidden="true" className="text-ink-3 py-1 text-xs">
            {d}
          </span>
        ))}
        {monthCells(month).map((date, i) => {
          if (!date) return <span key={`pad-${String(i)}`} />;
          const n = byDate.get(date) ?? 0;
          const inWeek = date >= weekStart && date <= weekEnd;
          const label = dateLabel(t.locale).format(utc(date));
          return (
            <button
              key={date}
              type="button"
              aria-current={date === today ? 'date' : undefined}
              aria-pressed={inWeek}
              aria-label={n === 0 ? label : plural(t.locale, t.calendar.month.dayCount, n, { date: label })}
              onClick={() => {
                onPick(date);
              }}
              className={`rounded-control relative flex min-h-9 items-center justify-center ${
                inWeek ? 'bg-gold-lt' : 'hover:bg-paper'
              } ${n > 0 ? 'text-ink font-semibold' : 'text-ink-2'} ${
                date === today ? 'ring-gold ring-2 ring-inset' : ''
              }`}
            >
              {Number(date.slice(8))}
              {n > 0 ? (
                <span aria-hidden="true" className="bg-gold absolute bottom-1 size-1 rounded-full" />
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
