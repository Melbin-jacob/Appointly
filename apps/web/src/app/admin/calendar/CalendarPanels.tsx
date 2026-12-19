'use client';

import { addDaysIso, type Appointment, queryKeys, zonedParts } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type CSSProperties, useMemo, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { AppointmentDrawer } from '@/components/admin/AppointmentDrawer';
import { BookingModal } from '@/components/admin/BookingModal';
import { MiniMonth } from '@/components/admin/MiniMonth';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api-client';
import { buildCalendarGrid, type GridChip, mondayOf } from '@/lib/calendar-grid';
import { useBusinessLookups } from '@/lib/use-business-lookups';

const rowTime = new Intl.DateTimeFormat('en-CA', { timeStyle: 'short', timeZone: 'UTC' });
const fmtRow = (minute: number) => rowTime.format(new Date(Date.UTC(2000, 0, 1, 0, minute)));
const dayHead = new Intl.DateTimeFormat('en-CA', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const weekDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });
const utc = (date: string) => new Date(`${date}T12:00:00Z`);

/** Staff colour as a chip: tinted background, coloured start border; dashed outline while pending. */
function chipStyle(color: string | null, pending: boolean, tint: number): CSSProperties {
  const c = color ?? 'var(--gold)';
  return {
    backgroundColor: `color-mix(in srgb, ${c} ${String(tint)}%, transparent)`,
    borderInlineStart: `3px solid ${c}`,
    ...(pending ? { outline: `1px dashed ${c}`, outlineOffset: '-1px' } : {}),
  };
}

/**
 * Week calendar (PRD §5.2): rows per slot over the widest open window, a column per open day (Sunday when it
 * opens), staff-name chips in their colours, two staff in one slot side by side, dashed = pending, shaded =
 * closed, "↳ Name" while a booking continues. Mini month to jump weeks; chips open the booking drawer.
 */
export function CalendarPanels() {
  const { businessId, timezone, staffId: myStaffId } = useActiveBusiness();
  const qc = useQueryClient();
  const [today] = useState(() => zonedParts(new Date(), timezone).date);
  const [weekStart, setWeekStart] = useState(() => mondayOf(today));
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [opened, setOpened] = useState<Appointment | null>(null);
  const [openError, setOpenError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);
  const [booked, setBooked] = useState<string | null>(null);
  const { lookups, staffById } = useBusinessLookups(businessId);

  const goToWeek = (monday: string) => {
    setWeekStart(monday);
    setMonth(monday.slice(0, 7));
  };

  const profile = useQuery({
    queryKey: queryKeys.business(businessId),
    queryFn: ({ signal }) => api.call('business.get', { businessId, signal }),
  });
  const week = useQuery({
    queryKey: queryKeys.calendarWeek(businessId, weekStart),
    queryFn: ({ signal }) => api.call('calendar.week', { query: { weekStart }, businessId, signal }),
  });
  const monthCounts = useQuery({
    queryKey: queryKeys.calendarMonth(businessId, month),
    queryFn: ({ signal }) => api.call('calendar.month', { query: { month }, businessId, signal }),
  });
  const step = profile.data?.business.slotMinutes ?? 30;
  const grid = useMemo(
    () => (week.data ? buildCalendarGrid(week.data.days, step, timezone) : null),
    [week.data, step, timezone],
  );

  const chipTime = new Intl.DateTimeFormat('en-CA', { timeStyle: 'short', timeZone: timezone });
  const open = async (id: string) => {
    setOpenError(null);
    try {
      const res = await qc.query({
        queryKey: queryKeys.appointments(businessId, { id }),
        queryFn: ({ signal }) => api.call('appointments.get', { params: { id }, businessId, signal }),
      });
      setOpened(res.appointment);
    } catch (err) {
      setOpenError(err);
    }
  };
  const chipLabel = (c: GridChip) =>
    format(c.pending ? en.calendar.chipPending : en.calendar.chipLabel, {
      staff: c.staffName,
      client: c.clientName,
      service: c.serviceName,
      time: chipTime.format(new Date(c.start)),
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          aria-label={en.calendar.prevWeek}
          onClick={() => {
            goToWeek(addDaysIso(weekStart, -7));
          }}
        >
          <span aria-hidden="true" className="rtl:-scale-x-100">
            ‹
          </span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={weekStart === mondayOf(today)}
          onClick={() => {
            goToWeek(mondayOf(today));
          }}
        >
          {en.calendar.thisWeek}
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-label={en.calendar.nextWeek}
          onClick={() => {
            goToWeek(addDaysIso(weekStart, 7));
          }}
        >
          <span aria-hidden="true" className="rtl:-scale-x-100">
            ›
          </span>
        </Button>
        <h2
          aria-live="polite"
          className="order-first w-full min-w-0 text-xl sm:order-none sm:w-auto sm:flex-1"
        >
          {format(en.calendar.weekLabel, { date: weekDate.format(utc(weekStart)) })}
        </h2>
        <Button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setBooked(null);
            setCreating(true);
          }}
        >
          {en.bookingForm.open}
        </Button>
      </div>
      <div aria-live="polite">{booked ? <Notice tone="success">{booked}</Notice> : null}</div>
      <ApiErrorNotice error={openError} />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <MiniMonth
          month={month}
          setMonth={setMonth}
          today={today}
          weekStart={weekStart}
          counts={monthCounts.data}
          onPick={(date) => {
            setWeekStart(mondayOf(date));
          }}
        />

        <section className="rounded-card border-border bg-card shadow-card min-w-0 flex-1 border">
          {week.error ? (
            <div className="p-4">
              <ApiErrorNotice error={week.error} onRetry={() => void week.refetch()} />
            </div>
          ) : !grid ? (
            <p className="text-ink-3 p-4">{en.common.loading}</p>
          ) : (
            <>
              <div className="border-border flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-3 text-sm">
                <span className="font-semibold">
                  {grid.total === 1 ? en.calendar.countOne : format(en.calendar.count, { n: grid.total })}
                </span>
                {grid.staff.map((s) => (
                  <span key={s.id} className="text-ink-2 inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: s.color ?? 'var(--gold)' }}
                    />
                    {s.name}
                  </span>
                ))}
                <span className="text-ink-3">{format(en.calendar.legend, { slot: step })}</span>
              </div>
              {grid.total === 0 ? <p className="text-ink-3 px-4 pt-3 text-sm">{en.calendar.empty}</p> : null}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-collapse text-sm">
                  <caption className="sr-only">
                    {format(en.calendar.gridCaption, { date: weekDate.format(utc(weekStart)) })}
                  </caption>
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="bg-card text-ink-3 sticky start-0 z-[1] w-20 px-2 py-2 text-start text-xs font-medium"
                      >
                        {en.calendar.time}
                      </th>
                      {grid.days.map((d) => (
                        <th
                          key={d.date}
                          scope="col"
                          className={`border-border border-s px-2 py-2 text-start font-semibold ${
                            d.date === today ? 'text-gold' : ''
                          } ${d.hours.isOpen ? '' : 'bg-paper'}`}
                        >
                          <span aria-current={d.date === today ? 'date' : undefined}>
                            {dayHead.format(utc(d.date))}
                          </span>
                          {d.hours.note || !d.hours.isOpen ? (
                            <span className="text-ink-3 block text-xs font-normal">
                              {d.hours.isOpen
                                ? d.hours.note
                                : d.hours.note
                                  ? format(en.calendar.closedNote, { note: d.hours.note })
                                  : en.calendar.closed}
                            </span>
                          ) : null}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {grid.rows.map((row) => (
                      <tr key={row.minute}>
                        <th
                          scope="row"
                          className={`border-border bg-card text-ink-3 sticky start-0 z-[1] border-t px-2 py-1.5 text-start text-xs font-normal whitespace-nowrap tabular-nums ${
                            row.minute % 60 ? 'opacity-70' : ''
                          }`}
                        >
                          {fmtRow(row.minute)}
                        </th>
                        {row.cells.map((cell, i) => (
                          <td
                            key={grid.days[i]?.date ?? i}
                            className={`border-border border-s border-t px-1.5 py-1 align-top ${
                              cell.closed ? 'bg-paper' : ''
                            }`}
                          >
                            {cell.chips.length || cell.continues.length ? (
                              <div className="flex flex-col gap-1">
                                {cell.chips.map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    aria-haspopup="dialog"
                                    aria-label={chipLabel(c)}
                                    title={chipLabel(c)}
                                    onClick={() => void open(c.id)}
                                    style={chipStyle(c.color, c.pending, 16)}
                                    className="rounded-control text-ink min-h-8 truncate px-2 py-1 text-start text-xs font-semibold"
                                  >
                                    {c.staffName}
                                  </button>
                                ))}
                                {cell.continues.map((c) => (
                                  <span
                                    key={c.staffId}
                                    title={format(en.calendar.continuesLabel, { name: c.staffName })}
                                    style={chipStyle(c.color, false, 9)}
                                    className="rounded-control text-ink-2 truncate px-2 py-1 text-xs opacity-80"
                                  >
                                    <span aria-hidden="true">
                                      {format(en.calendar.continues, { name: c.staffName })}
                                    </span>
                                    <span className="sr-only">
                                      {format(en.calendar.continuesLabel, { name: c.staffName })}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {opened ? (
        <AppointmentDrawer
          key={opened.id}
          appt={opened}
          timeZone={timezone}
          lookups={lookups}
          staff={(id) => staffById.get(id)}
          myStaffId={myStaffId}
          businessId={businessId}
          onClose={() => {
            setOpened(null);
          }}
        />
      ) : null}
      {creating ? (
        <BookingModal
          mode={{ kind: 'new' }}
          businessId={businessId}
          timeZone={timezone}
          onClose={() => {
            setCreating(false);
          }}
          onSaved={(appt) => {
            setBooked(format(en.bookingForm.created, { client: appt.client.name }));
            goToWeek(mondayOf(zonedParts(new Date(appt.start), timezone).date));
          }}
        />
      ) : null}
    </div>
  );
}
