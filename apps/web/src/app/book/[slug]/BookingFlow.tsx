'use client';

import {
  ApiError,
  type BookingDetailsFormOutput,
  bookingDetailsFormSchema,
  type BookingDetailsFormValues,
  type PublicBusiness,
  queryKeys,
  toPublicBooking,
} from '@appointly/shared';
import { errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { StaffAvatar } from '@/components/admin/StaffAvatar';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { api } from '@/lib/api-client';
import { dayLabel, nextDays, priceLabel, serviceGroups, staffFor, whenLabel } from '@/lib/book/helpers';
import { isSlotError } from '@/lib/booking-form';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';
import { localized } from '@/lib/i18n/resolver';

import { card, CodeStep, useCaptcha } from './VerifyCode';
import { WaitlistForm } from './WaitlistForm';

type Step = 'service' | 'staff' | 'time' | 'details' | 'code' | 'done' | 'waitlist';
type Slot = { start: string; staffId: string };
const ANY = 'any';

const choice =
  'rounded-control border-border hover:border-gold focus-visible:ring-gold-ring aria-pressed:border-gold aria-pressed:bg-gold-lt flex min-h-11 w-full items-center gap-3 border px-3 py-2 text-start focus-visible:ring-2 focus-visible:outline-none';

/**
 * The public booking flow (PRD §2.3 B, D-14): service → team member (or anyone) → day and free time →
 * details → emailed code (+ Turnstile) → request sent. Free times come from the availability API only;
 * the server re-checks and the database has the final word (SLOT_TAKEN sends the visitor back to pick again).
 */
export function BookingFlow({
  pub,
  today,
  start = null,
  turnstileSiteKey,
  embedded = false,
}: {
  pub: PublicBusiness;
  today: string;
  /** A waitlist offer link opens straight on its service and day (D-20). */
  start?: { serviceId: string; staffId: string | null; date: string } | null;
  turnstileSiteKey: string | null;
  /** Inside the embeddable widget's iframe: links keep `?embed=1`. */
  embedded?: boolean;
}) {
  const t = useCopy();
  const b = pub.business;
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>(start ? 'time' : 'service');
  const [serviceId, setServiceId] = useState<string | null>(start?.serviceId ?? null);
  const [staffChoice, setStaffChoice] = useState<string | null>(start ? (start.staffId ?? ANY) : null);
  const [date, setDate] = useState(start?.date ?? today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [details, setDetails] = useState<BookingDetailsFormOutput | null>(null);
  const [verified, setVerified] = useState<{ email: string; token: string } | null>(null);
  const [booked, setBooked] = useState<{ appointmentId: string; manageToken: string } | null>(null);
  const [notice, setNotice] = useState('');
  const idempotencyKey = useRef('');

  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    // Move focus to the new step's heading (not on first load).
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const service = pub.services.find((s) => s.id === serviceId);
  const eligible = staffFor(pub.staff, serviceId ?? undefined);
  const staffName = (id: string | null | undefined) => pub.staff.find((s) => s.id === id)?.displayName ?? '';
  const timeFmt = dateFmt(t.locale, { timeStyle: 'short', timeZone: b.timezone });

  const book = useMutation({
    mutationFn: (a: { token: string; v: BookingDetailsFormOutput; slot: Slot; serviceId: string }) =>
      api.call('public.createBooking', {
        body: toPublicBooking(
          {
            businessSlug: b.slug,
            serviceId: a.serviceId,
            staffId: a.slot.staffId,
            start: a.slot.start,
            verificationToken: a.token,
          },
          a.v,
        ),
        idempotencyKey: idempotencyKey.current,
      }),
    onSuccess: (r) => {
      setBooked({ appointmentId: r.appointmentId, manageToken: r.manageToken });
      setStep('done');
    },
    onError: (e) => {
      if (!(e instanceof ApiError)) return;
      if (isSlotError(e.code)) {
        setSlot(null);
        setNotice(errorCopy(e.code, t));
        void qc.invalidateQueries({ queryKey: queryKeys.publicBusiness(b.slug) });
        setStep('time');
      } else if (e.code === 'VERIFICATION_REQUIRED') {
        setVerified(null);
        setStep('details');
      }
    },
  });

  if (!b.acceptingBookings) {
    return <Notice tone="info">{format(t.book.notAccepting, { business: b.name })}</Notice>;
  }
  const groups = serviceGroups(pub.services, pub.staff);
  if (groups.length === 0) return <Notice tone="info">{t.book.noServices}</Notice>;

  const chooseService = (id: string) => {
    setServiceId(id);
    setSlot(null);
    setNotice('');
    const who = staffFor(pub.staff, id);
    if (who.length === 1 && who[0]) {
      setStaffChoice(who[0].id);
      setStep('time');
    } else {
      setStaffChoice(null);
      setStep('staff');
    }
  };
  const chooseSlot = (s: Slot) => {
    setSlot(s);
    setNotice('');
    book.reset();
    idempotencyKey.current = crypto.randomUUID();
    setStep('details');
  };
  const submitBooking = (token: string, v: BookingDetailsFormOutput) => {
    if (!slot || !serviceId) return;
    book.mutate({ token, v, slot, serviceId });
  };
  const restart = () => {
    setStep('service');
    setServiceId(null);
    setStaffChoice(null);
    setSlot(null);
    setBooked(null);
    setNotice('');
    setDate(today);
    book.reset();
  };

  if (step === 'done' && booked && slot && service) {
    const manageHref = `/book/${b.slug}/manage/${booked.appointmentId}${embedded ? '?embed=1' : ''}#${booked.manageToken}`;
    return (
      <section className={card} aria-labelledby="book-done">
        <h2 id="book-done" ref={heading} tabIndex={-1} className="text-2xl outline-none">
          {t.book.doneTitle}
        </h2>
        <p>
          {format(t.book.doneBody, {
            business: b.name,
            service: service.name,
            staff: staffName(slot.staffId),
            when: whenLabel(slot.start, b.timezone, t.locale),
          })}
        </p>
        <p className="text-ink-2">{t.book.doneHold}</p>
        <div className="flex flex-wrap gap-3">
          <a
            href={manageHref}
            className="rounded-control border-border inline-flex min-h-11 items-center border px-4 font-semibold"
          >
            {t.book.manageLink}
          </a>
          <Button type="button" variant="ghost" onClick={restart}>
            {t.book.bookAnother}
          </Button>
        </div>
      </section>
    );
  }

  const order: Step[] = ['service', 'staff', 'time', 'details'];
  const at = order.indexOf(step === 'code' ? 'details' : step === 'waitlist' ? 'time' : step);
  const summary: { key: Step; label: string; value: ReactNode }[] = [];
  if (service && at > 0) {
    const price = priceLabel(service.price, service.currency, t.locale);
    summary.push({
      key: 'service',
      label: t.book.service,
      value: [service.name, format(t.book.mins, { n: service.durationMins }), price]
        .filter(Boolean)
        .join(' · '),
    });
  }
  if (staffChoice && at > 1 && eligible.length > 1) {
    summary.push({
      key: 'staff',
      label: t.book.staff,
      value: staffChoice === ANY ? t.book.anyone : staffName(staffChoice),
    });
  }
  if (slot && at > 2) {
    summary.push({
      key: 'time',
      label: t.book.time,
      value:
        staffChoice === ANY
          ? `${whenLabel(slot.start, b.timezone, t.locale)} · ${staffName(slot.staffId)}`
          : whenLabel(slot.start, b.timezone, t.locale),
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {summary.length > 0 ? (
        <ol aria-label={t.book.stepsLabel} className={`${card} gap-2`}>
          {summary.map((s) => (
            <li key={s.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="text-ink-3 block text-sm">{s.label}</span>
                <span className="font-semibold">{s.value}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                aria-label={`${t.book.change}: ${s.label}`}
                onClick={() => {
                  setStep(s.key);
                }}
              >
                {t.book.change}
              </Button>
            </li>
          ))}
        </ol>
      ) : null}

      {notice ? <Notice tone="error">{notice}</Notice> : null}

      {step === 'service' ? (
        <section className={card} aria-labelledby="book-service">
          <h2 id="book-service" ref={heading} tabIndex={-1} className="text-2xl outline-none">
            {t.book.chooseService}
          </h2>
          {groups.map(([category, list]) => (
            <div key={category ?? '-'} className="flex flex-col gap-2">
              {category ? (
                <h3 className="text-ink-2 font-semibold">
                  <bdi>{category}</bdi>
                </h3>
              ) : null}
              <ul className="flex flex-col gap-2">
                {list.map((s) => {
                  const price = priceLabel(s.price, s.currency, t.locale);
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        className={choice}
                        aria-pressed={s.id === serviceId}
                        onClick={() => {
                          chooseService(s.id);
                        }}
                      >
                        {s.icon ? (
                          <span aria-hidden="true" className="text-2xl">
                            {s.icon}
                          </span>
                        ) : null}
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          <span className="block font-semibold">
                            <bdi>{s.name}</bdi>
                          </span>
                          {s.description ? (
                            <span className="text-ink-2 block text-sm">
                              <bdi>{s.description}</bdi>
                            </span>
                          ) : null}
                        </span>
                        <span className="text-ink-2 shrink-0 text-end text-sm">
                          {format(t.book.mins, { n: s.durationMins })}
                          {price ? <span className="text-ink block font-semibold">{price}</span> : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      ) : null}

      {step === 'staff' ? (
        <section className={card} aria-labelledby="book-staff">
          <h2 id="book-staff" ref={heading} tabIndex={-1} className="text-2xl outline-none">
            {t.book.chooseStaff}
          </h2>
          <ul className="flex flex-col gap-2">
            {[
              { id: ANY, displayName: t.book.anyone, role: t.book.anyoneHint, photoUrl: null },
              ...eligible,
            ].map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={choice}
                  aria-pressed={p.id === staffChoice}
                  onClick={() => {
                    setStaffChoice(p.id);
                    setSlot(null);
                    setStep('time');
                  }}
                >
                  <StaffAvatar name={p.displayName} color={null} photoUrl={p.photoUrl} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="block font-semibold">{p.displayName}</span>
                    {p.role ? (
                      <span className="text-ink-2 block text-sm">
                        <bdi>{p.role}</bdi>
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {step === 'time' && serviceId && staffChoice ? (
        <TimeStep
          slug={b.slug}
          serviceId={serviceId}
          staffId={staffChoice === ANY ? undefined : staffChoice}
          today={today}
          date={date}
          onDate={setDate}
          timeFmt={timeFmt}
          timeZone={b.timezone}
          headingRef={heading}
          showStaff={staffChoice === ANY}
          staffName={staffName}
          onPick={chooseSlot}
          businessName={b.name}
          onWaitlist={() => {
            setNotice('');
            setStep('waitlist');
          }}
        />
      ) : null}

      {step === 'waitlist' && serviceId && staffChoice ? (
        <WaitlistForm
          pub={pub}
          serviceId={serviceId}
          staffId={staffChoice === ANY ? undefined : staffChoice}
          date={date}
          today={today}
          verified={verified}
          onVerified={setVerified}
          turnstileSiteKey={turnstileSiteKey}
          headingRef={heading}
          onBack={() => {
            setStep('time');
          }}
        />
      ) : null}

      {step === 'details' ? (
        <DetailsStep
          slug={b.slug}
          initial={details}
          headingRef={heading}
          turnstileSiteKey={turnstileSiteKey}
          booking={book.isPending}
          bookingError={book.error}
          onVerified={(v, codeSentTo) => {
            setDetails(v);
            if (codeSentTo === null && verified) {
              submitBooking(verified.token, v);
            } else {
              setStep('code');
            }
          }}
          alreadyVerified={(email) => verified?.email === email.trim().toLowerCase()}
        />
      ) : null}

      {step === 'code' && details ? (
        <CodeStep
          email={details.email}
          slug={b.slug}
          headingRef={heading}
          busy={book.isPending}
          submitError={book.error instanceof ApiError && !isSlotError(book.error.code) ? book.error : null}
          turnstileSiteKey={turnstileSiteKey}
          onToken={(token) => {
            setVerified({ email: details.email.trim().toLowerCase(), token });
            submitBooking(token, details);
          }}
        />
      ) : null}

      <PolicyNote pub={pub} />
    </div>
  );
}

function TimeStep({
  slug,
  serviceId,
  staffId,
  today,
  date,
  onDate,
  timeFmt,
  timeZone,
  headingRef,
  showStaff,
  staffName,
  onPick,
  businessName,
  onWaitlist,
}: {
  slug: string;
  serviceId: string;
  staffId: string | undefined;
  today: string;
  date: string;
  onDate: (d: string) => void;
  timeFmt: Intl.DateTimeFormat;
  timeZone: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  showStaff: boolean;
  staffName: (id: string) => string;
  onPick: (s: Slot) => void;
  businessName: string;
  /** A fully booked day (open, but no free times) offers the waitlist. */
  onWaitlist: () => void;
}) {
  const t = useCopy();
  const q = { serviceId, date, ...(staffId ? { staffId } : {}) };
  const times = useQuery({
    queryKey: queryKeys.publicAvailability(slug, q),
    queryFn: () => api.call('public.availability', { params: { slug }, query: q }),
  });
  const days = nextDays(today);
  const laterId = useId();
  const dayListId = useId();

  return (
    <section className={card} aria-labelledby="book-time">
      <h2 id="book-time" ref={headingRef} tabIndex={-1} className="text-2xl outline-none">
        {t.book.chooseTime}
      </h2>
      <div className="flex flex-col gap-2">
        <h3 id={dayListId} className="text-ink-2 font-semibold">
          {t.book.day}
        </h3>
        <ul aria-labelledby={dayListId} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((d) => (
            <li key={d} className="shrink-0">
              <button
                type="button"
                aria-pressed={d === date}
                onClick={() => {
                  onDate(d);
                }}
                className="rounded-control border-border aria-pressed:border-gold aria-pressed:bg-gold-lt focus-visible:ring-gold-ring min-h-11 border px-3 py-1 text-sm whitespace-nowrap focus-visible:ring-2 focus-visible:outline-none"
              >
                {dayLabel(d, t.locale)}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor={laterId} className="text-ink-2">
            {t.book.laterDate}
          </label>
          <input
            id={laterId}
            type="date"
            min={today}
            value={date}
            onChange={(e) => {
              if (e.target.value >= today) onDate(e.target.value);
            }}
            className="rounded-control border-border bg-paper text-ink min-h-11 border px-2"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2" aria-live="polite">
        <h3 className="font-semibold">{format(t.book.timesFor, { day: dayLabel(date, t.locale, true) })}</h3>
        {times.error ? (
          <ApiErrorNotice error={times.error} retry />
        ) : !times.data ? (
          <p className="text-ink-3 text-sm">{t.bookingForm.loadingTimes}</p>
        ) : times.data.status === 'closed' ? (
          <p className="text-ink-2">
            {times.data.note
              ? format(t.bookingForm.closedNote, { note: times.data.note })
              : t.bookingForm.closed}
          </p>
        ) : times.data.status === 'staff_off' ? (
          <p className="text-ink-2">{format(t.bookingForm.staffOff, { name: staffName(staffId ?? '') })}</p>
        ) : times.data.slots.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-ink-2">{t.book.noTimes}</p>
            <p>{format(t.book.waitlist.offer, { business: businessName })}</p>
            <Button type="button" variant="ghost" onClick={onWaitlist}>
              {t.book.waitlist.join}
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
            {times.data.slots.map((s) => (
              <li key={`${s.start}-${s.staffId}`}>
                <button
                  type="button"
                  onClick={() => {
                    onPick({ start: s.start, staffId: s.staffId });
                  }}
                  className="rounded-control border-border hover:border-gold focus-visible:ring-gold-ring flex min-h-11 w-full flex-col items-center justify-center border px-2 py-1 font-semibold focus-visible:ring-2 focus-visible:outline-none"
                >
                  {timeFmt.format(new Date(s.start))}
                  {showStaff ? (
                    <span className="text-ink-3 text-xs font-normal">{staffName(s.staffId)}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-ink-3 text-xs">{format(t.book.tzNote, { tz: timeZone })}</p>
      </div>
    </section>
  );
}

function DetailsStep({
  slug,
  initial,
  headingRef,
  turnstileSiteKey,
  booking,
  bookingError,
  onVerified,
  alreadyVerified,
}: {
  slug: string;
  initial: BookingDetailsFormOutput | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  turnstileSiteKey: string | null;
  booking: boolean;
  bookingError: unknown;
  /** `codeSentTo` null = this email is already verified in this visit, book straight away. */
  onVerified: (v: BookingDetailsFormOutput, codeSentTo: string | null) => void;
  alreadyVerified: (email: string) => boolean;
}) {
  const t = useCopy();
  const form = useForm<BookingDetailsFormValues, unknown, BookingDetailsFormOutput>({
    resolver: localized(zodResolver(bookingDetailsFormSchema), t),
    defaultValues: initial ?? { name: '', email: '', phone: '', note: '', smsConsent: false },
  });
  const errors = form.formState.errors;
  const captcha = useCaptcha(turnstileSiteKey);
  const send = useMutation({
    mutationFn: (a: { email: string; token: string }) =>
      api.call('public.verifyStart', {
        body: { businessSlug: slug, email: a.email, turnstileToken: a.token },
      }),
    onSettled: captcha.used,
  });

  return (
    <form
      noValidate
      className={card}
      aria-labelledby="book-details"
      onSubmit={(e) => {
        void form.handleSubmit((v) => {
          if (alreadyVerified(v.email)) {
            onVerified(v, null);
            return;
          }
          if (!captcha.token) return;
          send.mutate(
            { email: v.email, token: captcha.token },
            {
              onSuccess: () => {
                onVerified(v, v.email);
              },
            },
          );
        })(e);
      }}
    >
      <h2 id="book-details" ref={headingRef} tabIndex={-1} className="text-2xl outline-none">
        {t.book.details}
      </h2>
      <TextField
        label={t.book.name}
        autoComplete="name"
        error={errors.name?.message}
        {...form.register('name')}
      />
      <TextField
        label={t.book.email}
        type="email"
        autoComplete="email"
        hint={t.book.emailHint}
        error={errors.email?.message}
        {...form.register('email')}
      />
      <TextField
        label={t.book.phone}
        type="tel"
        autoComplete="tel"
        error={errors.phone?.message}
        {...form.register('phone')}
      />
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="accent-gold size-5" {...form.register('smsConsent')} />
        <span>{t.book.smsConsent}</span>
      </label>
      <TextAreaField
        label={t.book.note}
        maxLength={1000}
        error={errors.note?.message}
        {...form.register('note')}
      />
      {captcha.widget}
      <ApiErrorNotice error={send.error ?? bookingError} />
      <div>
        <Button type="submit" disabled={send.isPending || booking || !captcha.token}>
          {send.isPending || booking
            ? t.common.loading
            : turnstileSiteKey && !captcha.token
              ? t.book.captchaWait
              : t.book.sendCode}
        </Button>
      </div>
    </form>
  );
}

function PolicyNote({ pub }: { pub: PublicBusiness }) {
  const t = useCopy();
  const p = pub.policy;
  if (!p.policyText && !p.hoursNotice) return null;
  return (
    <aside className="text-ink-2 border-border border-t pt-4 text-sm" aria-label={t.book.policyTitle}>
      <h2 className="text-ink mb-1 font-semibold">{t.book.policyTitle}</h2>
      {/* The shop's own wording when it has one; otherwise the notice period. */}
      {!p.policyText && p.hoursNotice ? <p>{format(t.book.policyNotice, { hours: p.hoursNotice })}</p> : null}
      {p.policyText ? (
        <p className="[overflow-wrap:anywhere] whitespace-pre-line">
          <bdi>{p.policyText}</bdi>
        </p>
      ) : null}
    </aside>
  );
}
