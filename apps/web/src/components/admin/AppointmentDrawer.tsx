'use client';

import type { Appointment } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { canCancel, pendingRouting, showUpAction } from '@/lib/appointments';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';
import { useAppointmentActions } from '@/lib/use-appointment-actions';

import { ApiErrorNotice } from './ApiErrorNotice';
import type { RowLookups } from './AppointmentRow';
import { BookingModal } from './BookingModal';
import { PendingDecision } from './PendingDecision';
import { StatusPill } from './StatusPill';

export interface DrawerStaff {
  name: string;
  hasLogin: boolean;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-ink-3 text-sm">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/**
 * Booking details in a side sheet (native modal <dialog>: focus trapped, Esc closes, focus returns to the
 * opener). Shows the client's contact and reliability, notes and hold, and the actions the booking allows:
 * decide (with "Decide myself" routing), record or correct show-up, cancel.
 */
export function AppointmentDrawer({
  appt: initial,
  timeZone,
  lookups,
  staff,
  myStaffId,
  businessId,
  onClose,
}: {
  appt: Appointment;
  timeZone: string;
  lookups: RowLookups;
  staff: (id: string) => DrawerStaff | undefined;
  myStaffId: string | null;
  businessId: string;
  onClose: () => void;
}) {
  const t = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const [appt, setAppt] = useState(initial);
  const [now] = useState(() => Date.now());
  const [note, setNote] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [lateCancel, setLateCancel] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const actions = useAppointmentActions(businessId, (next) => {
    setAppt(next);
    setCancelling(false);
    const client = next.client.name;
    setDone(
      next.status === 'accepted'
        ? format(t.appointments.accepted, { client })
        : next.status === 'declined'
          ? format(t.appointments.declined, { client })
          : next.status === 'cancelled'
            ? format(t.appointments.cancel.done, { client })
            : t.appointments.showUp.saved,
    );
  });

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  const dateTime = dateFmt(t.locale, { dateStyle: 'full', timeStyle: 'short', timeZone });
  const minutes = Math.round((Date.parse(appt.end) - Date.parse(appt.start)) / 60_000);
  const st = staff(appt.staffId);
  const staffName = st?.name ?? t.dashboard.unknownStaff;
  const { reliability: rel } = appt.client;
  const client = appt.client.name;
  const showUp = showUpAction(appt, now);
  const showUpBusy = actions.showUp.isPending;

  return (
    <>
      <dialog
        ref={dialog}
        aria-labelledby="appt-drawer-title"
        onClose={onClose}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="sheet bg-card text-ink m-0 h-dvh max-h-none w-[min(28rem,100vw)] max-w-none p-0 backdrop:bg-black/50 open:flex open:flex-col"
        style={{ insetInlineEnd: 0, insetInlineStart: 'auto' }}
      >
        <div className="border-border flex items-start gap-3 border-b p-4">
          <div className="min-w-0 flex-1">
            <h2 id="appt-drawer-title" className="text-2xl [overflow-wrap:anywhere]">
              {client}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <StatusPill status={appt.status} />
              {rel.badge === 'red' ? (
                <span className="bg-rose-bg text-rose rounded-control px-1.5 text-xs font-semibold">
                  ⚠ {plural(t.locale, t.dashboard.riskBadge, rel.noShows)}
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label={t.appointments.drawer.close}
            className="rounded-control flex size-11 shrink-0 items-center justify-center text-xl hover:bg-black/5"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
          {done ? <Notice tone="success">{done}</Notice> : null}

          <dl className="grid gap-3">
            <Field label={t.appointments.drawer.when}>
              <time dateTime={appt.start}>{dateTime.format(new Date(appt.start))}</time>
              <span className="text-ink-3"> · {format(t.dashboard.duration, { n: minutes })}</span>
            </Field>
            <Field label={t.appointments.drawer.service}>
              {lookups.serviceName(appt.serviceId) ?? t.dashboard.unknownService}
            </Field>
            <Field label={t.appointments.drawer.staff}>{staffName}</Field>
          </dl>

          <section aria-labelledby="appt-client" className="flex flex-col gap-2">
            <h3 id="appt-client" className="text-lg">
              {t.appointments.drawer.client}
            </h3>
            <dl className="grid gap-3">
              {appt.client.phone ? (
                <Field label={t.appointments.drawer.phone}>
                  <a className="underline underline-offset-4" href={`tel:${appt.client.phone}`}>
                    {appt.client.phone}
                  </a>
                </Field>
              ) : null}
              {appt.client.email ? (
                <Field label={t.appointments.drawer.email}>
                  <a className="underline underline-offset-4" href={`mailto:${appt.client.email}`}>
                    {appt.client.email}
                  </a>
                </Field>
              ) : null}
            </dl>
            <p className="text-ink-2 text-sm">
              {[
                plural(t.locale, t.clients.visits, rel.total),
                plural(t.locale, t.clients.noShows, rel.noShows),
                plural(t.locale, t.clients.lateCancels, rel.lateCancels),
              ].join(' · ')}
              {rel.lastVisit
                ? ` · ${format(t.appointments.drawer.lastVisit, {
                    date: dateFmt(t.locale, { dateStyle: 'medium', timeZone }).format(
                      new Date(rel.lastVisit),
                    ),
                  })}`
                : null}
            </p>
            {rel.badge === 'red' ? (
              <p className="text-rose text-sm">
                {plural(t.locale, t.appointments.drawer.riskHint, rel.noShows)}
              </p>
            ) : null}
          </section>

          {appt.note || appt.decisionNote || appt.cancelledAt ? (
            <dl className="grid gap-3">
              {appt.note ? <Field label={t.appointments.drawer.clientNote}>{appt.note}</Field> : null}
              {appt.decisionNote ? (
                <Field label={t.appointments.drawer.decisionNote}>{appt.decisionNote}</Field>
              ) : null}
              {appt.cancelledAt ? (
                <Field
                  label={format(t.appointments.drawer.cancelled, {
                    when: dateTime.format(new Date(appt.cancelledAt)),
                  })}
                >
                  {appt.cancelReason
                    ? format(t.appointments.drawer.cancelReason, { reason: appt.cancelReason })
                    : '—'}
                  {appt.lateCancel ? (
                    <span className="bg-rose-bg text-rose rounded-control ms-2 px-1.5 text-xs font-semibold">
                      {t.appointments.drawer.lateCancel}
                    </span>
                  ) : null}
                </Field>
              ) : null}
            </dl>
          ) : null}

          {appt.status === 'pending' ? (
            <section aria-labelledby="appt-decide" className="flex flex-col gap-3">
              <h3 id="appt-decide" className="text-lg">
                {t.appointments.drawer.decisionTitle}
              </h3>
              {appt.holdExpiresAt ? (
                <p className="text-ink-2 text-sm">
                  {format(t.appointments.drawer.holdUntil, {
                    when: dateTime.format(new Date(appt.holdExpiresAt)),
                  })}
                </p>
              ) : null}
              <TextField
                label={t.appointments.drawer.note}
                value={note}
                maxLength={500}
                onChange={(e) => {
                  setNote(e.target.value);
                }}
              />
              <PendingDecision
                appt={appt}
                routing={pendingRouting(appt, st, myStaffId, now)}
                staffName={staffName}
                decide={actions.decide}
                note={note}
              />
            </section>
          ) : null}

          {showUp ? (
            <section aria-labelledby="appt-showup" className="flex flex-col gap-3">
              <h3 id="appt-showup" className="text-lg">
                {showUp === 'ask'
                  ? format(t.appointments.showUp.ask, { client })
                  : t.appointments.showUp.correctTitle}
              </h3>
              <div className="flex flex-wrap gap-2">
                {showUp === 'ask' ? (
                  <>
                    <Button
                      type="button"
                      disabled={showUpBusy}
                      aria-label={format(t.appointments.showUp.showedLabel, { client })}
                      onClick={() => {
                        actions.showUp.mutate({ id: appt.id, showed: true });
                      }}
                    >
                      {t.appointments.showUp.showed}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={showUpBusy}
                      aria-label={format(t.appointments.showUp.noShowLabel, { client })}
                      onClick={() => {
                        actions.showUp.mutate({ id: appt.id, showed: false });
                      }}
                    >
                      {t.appointments.showUp.noShow}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={showUpBusy}
                    onClick={() => {
                      actions.showUp.mutate({ id: appt.id, showed: appt.status === 'no_show' });
                    }}
                  >
                    {appt.status === 'no_show'
                      ? t.appointments.showUp.markDone
                      : t.appointments.showUp.markNoShow}
                  </Button>
                )}
              </div>
              <ApiErrorNotice error={actions.showUp.error} />
            </section>
          ) : null}

          {canCancel(appt, now) && !cancelling ? (
            <Button
              type="button"
              variant="ghost"
              aria-haspopup="dialog"
              className="self-start"
              onClick={() => {
                setDone(null);
                setEditing(true);
              }}
            >
              {t.bookingForm.edit}
            </Button>
          ) : null}

          {canCancel(appt, now) ? (
            <section aria-label={t.appointments.cancel.open} className="flex flex-col gap-3">
              {cancelling ? (
                <form
                  className="rounded-card border-border flex flex-col gap-3 border p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    actions.cancel.mutate({ id: appt.id, reason, lateCancel });
                  }}
                >
                  <h3 className="text-lg">{t.appointments.cancel.title}</h3>
                  <TextField
                    label={t.appointments.cancel.reason}
                    value={reason}
                    maxLength={500}
                    onChange={(e) => {
                      setReason(e.target.value);
                    }}
                  />
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={lateCancel}
                      onChange={(e) => {
                        setLateCancel(e.target.checked);
                      }}
                    />
                    {t.appointments.cancel.lateCancel}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" variant="danger" disabled={actions.cancel.isPending}>
                      {t.appointments.cancel.confirm}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setCancelling(false);
                      }}
                    >
                      {t.appointments.cancel.back}
                    </Button>
                  </div>
                  <ApiErrorNotice error={actions.cancel.error} />
                </form>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-rose self-start"
                  onClick={() => {
                    setCancelling(true);
                  }}
                >
                  {t.appointments.cancel.open}
                </Button>
              )}
            </section>
          ) : null}
        </div>
      </dialog>
      {editing ? (
        <BookingModal
          mode={{ kind: 'edit', appt }}
          businessId={businessId}
          timeZone={timeZone}
          onClose={() => {
            setEditing(false);
          }}
          onSaved={(next) => {
            setAppt(next);
            setDone(t.bookingForm.saved);
          }}
        />
      ) : null}
    </>
  );
}
