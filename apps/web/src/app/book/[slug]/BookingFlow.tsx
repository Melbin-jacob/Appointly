'use client';

import {
  ApiError,
  type BookingCodeForm,
  bookingCodeFormSchema,
  type BookingDetailsFormOutput,
  bookingDetailsFormSchema,
  type BookingDetailsFormValues,
  type PublicBusiness,
  queryKeys,
  toPublicBooking,
} from '@appointly/shared';
import { en, errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { StaffAvatar } from '@/components/admin/StaffAvatar';
import { Turnstile } from '@/components/book/Turnstile';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { api } from '@/lib/api-client';
import { dayLabel, nextDays, priceLabel, serviceGroups, staffFor, whenLabel } from '@/lib/book/helpers';
import { isSlotError } from '@/lib/booking-form';

type Step = 'service' | 'staff' | 'time' | 'details' | 'code' | 'done';
type Slot = { start: string; staffId: string };
const ANY = 'any';

/** Without a Turnstile site key (local dev, tests) the server skips the check; any token will do. */
const NO_CAPTCHA_TOKEN = 'no-captcha';

const card = 'rounded-card border-border bg-card shadow-card flex flex-col gap-4 border p-4 sm:p-6';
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
  turnstileSiteKey,
  embedded = false,
}: {
  pub: PublicBusiness;
  today: string;
  turnstileSiteKey: string | null;
  /** Inside the embeddable widget's iframe: links keep `?embed=1`. */
  embedded?: boolean;
}) {
  const b = pub.business;
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>('service');
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staffChoice, setStaffChoice] = useState<string | null>(null);
  const [date, setDate] = useState(today);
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
  const timeFmt = new Intl.DateTimeFormat('en-CA', { timeStyle: 'short', timeZone: b.timezone });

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
        setNotice(errorCopy(e.code));
        void qc.invalidateQueries({ queryKey: queryKeys.publicBusiness(b.slug) });
        setStep('time');
      } else if (e.code === 'VERIFICATION_REQUIRED') {
        setVerified(null);
        setStep('details');
      }
    },
  });

  if (!b.acceptingBookings) {
    return <Notice tone="info">{format(en.book.notAccepting, { business: b.name })}</Notice>;
  }
  const groups = serviceGroups(pub.services, pub.staff);
  if (groups.length === 0) return <Notice tone="info">{en.book.noServices}</Notice>;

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
          {en.book.doneTitle}
        </h2>
        <p>
          {format(en.book.doneBody, {
            business: b.name,
            service: service.name,
            staff: staffName(slot.staffId),
            when: whenLabel(slot.start, b.timezone),
          })}
        </p>
        <p className="text-ink-2">{en.book.doneHold}</p>
        <div className="flex flex-wrap gap-3">
          <a
            href={manageHref}
            className="rounded-control border-border inline-flex min-h-11 items-center border px-4 font-semibold"
          >
            {en.book.manageLink}
          </a>
          <Button type="button" variant="ghost" onClick={restart}>
            {en.book.bookAnother}
          </Button>
        </div>
      </section>
    );
  }

  const order: Step[] = ['service', 'staff', 'time', 'details'];
  const at = order.indexOf(step === 'code' ? 'details' : step);
  const summary: { key: Step; label: string; value: ReactNode }[] = [];
  if (service && at > 0) {
    const price = priceLabel(service.price, service.currency);
    summary.push({
      key: 'service',
      label: en.book.service,
      value: [service.name, format(en.book.mins, { n: service.durationMins }), price]
        .filter(Boolean)
        .join(' · '),
    });
  }
  if (staffChoice && at > 1 && eligible.length > 1) {
    summary.push({
      key: 'staff',
      label: en.book.staff,
      value: staffChoice === ANY ? en.book.anyone : staffName(staffChoice),
    });
  }
  if (slot && at > 2) {
    summary.push({
      key: 'time',
      label: en.book.time,
      value:
        staffChoice === ANY
          ? `${whenLabel(slot.start, b.timezone)} · ${staffName(slot.staffId)}`
          : whenLabel(slot.start, b.timezone),
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {summary.length > 0 ? (
        <ol aria-label={en.book.stepsLabel} className={`${card} gap-2`}>
          {summary.map((s) => (
            <li key={s.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="text-ink-3 block text-sm">{s.label}</span>
                <span className="font-semibold">{s.value}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                aria-label={`${en.book.change}: ${s.label}`}
                onClick={() => {
                  setStep(s.key);
                }}
              >
                {en.book.change}
              </Button>
            </li>
          ))}
        </ol>
      ) : null}

      {notice ? <Notice tone="error">{notice}</Notice> : null}

      {step === 'service' ? (
        <section className={card} aria-labelledby="book-service">
          <h2 id="book-service" ref={heading} tabIndex={-1} className="text-2xl outline-none">
            {en.book.chooseService}
          </h2>
          {groups.map(([category, list]) => (
            <div key={category ?? '-'} className="flex flex-col gap-2">
              {category ? <h3 className="text-ink-2 font-semibold">{category}</h3> : null}
              <ul className="flex flex-col gap-2">
                {list.map((s) => {
                  const price = priceLabel(s.price, s.currency);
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
                          <span className="block font-semibold">{s.name}</span>
                          {s.description ? (
                            <span className="text-ink-2 block text-sm">{s.description}</span>
                          ) : null}
                        </span>
                        <span className="text-ink-2 shrink-0 text-end text-sm">
                          {format(en.book.mins, { n: s.durationMins })}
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
            {en.book.chooseStaff}
          </h2>
          <ul className="flex flex-col gap-2">
            {[
              { id: ANY, displayName: en.book.anyone, role: en.book.anyoneHint, photoUrl: null },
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
                    {p.role ? <span className="text-ink-2 block text-sm">{p.role}</span> : null}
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
          booking={book.isPending}
          bookingError={book.error}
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
}) {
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
        {en.book.chooseTime}
      </h2>
      <div className="flex flex-col gap-2">
        <h3 id={dayListId} className="text-ink-2 font-semibold">
          {en.book.day}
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
                {dayLabel(d)}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor={laterId} className="text-ink-2">
            {en.book.laterDate}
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
        <h3 className="font-semibold">{format(en.book.timesFor, { day: dayLabel(date, true) })}</h3>
        {times.error ? (
          <ApiErrorNotice error={times.error} onRetry={() => void times.refetch()} />
        ) : !times.data ? (
          <p className="text-ink-3 text-sm">{en.bookingForm.loadingTimes}</p>
        ) : times.data.status === 'closed' ? (
          <p className="text-ink-2">
            {times.data.note
              ? format(en.bookingForm.closedNote, { note: times.data.note })
              : en.bookingForm.closed}
          </p>
        ) : times.data.status === 'staff_off' ? (
          <p className="text-ink-2">{format(en.bookingForm.staffOff, { name: staffName(staffId ?? '') })}</p>
        ) : times.data.slots.length === 0 ? (
          <p className="text-ink-2">{en.book.noTimes}</p>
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
        <p className="text-ink-3 text-xs">{format(en.book.tzNote, { tz: timeZone })}</p>
      </div>
    </section>
  );
}

/** Turnstile when configured; otherwise a placeholder token (the server skips the check outside production). */
function useCaptcha(siteKey: string | null) {
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  return {
    token: siteKey ? token : NO_CAPTCHA_TOKEN,
    widget: siteKey ? (
      <div className="flex flex-col gap-1">
        <span className="text-ink-3 text-sm">{en.book.captcha}</span>
        <Turnstile siteKey={siteKey} onToken={setToken} resetKey={resetKey} />
      </div>
    ) : null,
    /** A token is single use: ask for a new one after sending it. */
    used: () => {
      if (siteKey) setResetKey((k) => k + 1);
    },
  };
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
  const form = useForm<BookingDetailsFormValues, unknown, BookingDetailsFormOutput>({
    resolver: zodResolver(bookingDetailsFormSchema),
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
        {en.book.details}
      </h2>
      <TextField
        label={en.book.name}
        autoComplete="name"
        error={errors.name?.message}
        {...form.register('name')}
      />
      <TextField
        label={en.book.email}
        type="email"
        autoComplete="email"
        hint={en.book.emailHint}
        error={errors.email?.message}
        {...form.register('email')}
      />
      <TextField
        label={en.book.phone}
        type="tel"
        autoComplete="tel"
        error={errors.phone?.message}
        {...form.register('phone')}
      />
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="accent-gold size-5" {...form.register('smsConsent')} />
        <span>{en.book.smsConsent}</span>
      </label>
      <TextAreaField
        label={en.book.note}
        maxLength={1000}
        error={errors.note?.message}
        {...form.register('note')}
      />
      {captcha.widget}
      <ApiErrorNotice error={send.error ?? bookingError} />
      <div>
        <Button type="submit" disabled={send.isPending || booking || !captcha.token}>
          {send.isPending || booking
            ? en.common.loading
            : turnstileSiteKey && !captcha.token
              ? en.book.captchaWait
              : en.book.sendCode}
        </Button>
      </div>
    </form>
  );
}

function CodeStep({
  email,
  slug,
  headingRef,
  booking,
  bookingError,
  turnstileSiteKey,
  onToken,
}: {
  email: string;
  slug: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  booking: boolean;
  bookingError: unknown;
  turnstileSiteKey: string | null;
  onToken: (verificationToken: string) => void;
}) {
  const form = useForm<BookingCodeForm>({
    resolver: zodResolver(bookingCodeFormSchema),
    defaultValues: { code: '' },
  });
  const check = useMutation({
    mutationFn: (code: string) => api.call('public.verifyCheck', { body: { email, code } }),
    onSuccess: (r) => {
      onToken(r.verificationToken);
    },
  });
  const captcha = useCaptcha(turnstileSiteKey);
  const resend = useMutation({
    mutationFn: (token: string) =>
      api.call('public.verifyStart', { body: { businessSlug: slug, email, turnstileToken: token } }),
    onSettled: captcha.used,
  });
  // A booking failure the visitor can fix here (e.g. rate limit) shows below; slot / verification
  // problems move the flow back a step instead.
  const failure =
    check.error ??
    resend.error ??
    (bookingError instanceof ApiError && !isSlotError(bookingError.code) ? bookingError : null);

  return (
    <form
      noValidate
      className={card}
      aria-labelledby="book-code"
      onSubmit={(e) => {
        void form.handleSubmit((v) => {
          check.mutate(v.code);
        })(e);
      }}
    >
      <h2 id="book-code" ref={headingRef} tabIndex={-1} className="text-2xl outline-none">
        {en.book.codeTitle}
      </h2>
      <p className="[overflow-wrap:anywhere]">{format(en.book.codeSent, { email })}</p>
      <TextField
        label={en.book.code}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        error={form.formState.errors.code?.message}
        {...form.register('code')}
      />
      <ApiErrorNotice error={failure} />
      <p role="status" className="text-success font-semibold empty:hidden">
        {resend.isSuccess ? en.book.resent : ''}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={check.isPending || booking}>
          {check.isPending || booking ? en.common.loading : en.book.submit}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={resend.isPending || !captcha.token}
          onClick={() => {
            if (captcha.token) resend.mutate(captcha.token);
          }}
        >
          {en.book.resend}
        </Button>
      </div>
      {captcha.widget}
    </form>
  );
}

function PolicyNote({ pub }: { pub: PublicBusiness }) {
  const p = pub.policy;
  if (!p.policyText && !p.hoursNotice) return null;
  return (
    <aside className="text-ink-2 border-border border-t pt-4 text-sm" aria-label={en.book.policyTitle}>
      <h2 className="text-ink mb-1 font-semibold">{en.book.policyTitle}</h2>
      {/* The shop's own wording when it has one; otherwise the notice period. */}
      {!p.policyText && p.hoursNotice ? (
        <p>{format(en.book.policyNotice, { hours: p.hoursNotice })}</p>
      ) : null}
      {p.policyText ? <p className="[overflow-wrap:anywhere] whitespace-pre-line">{p.policyText}</p> : null}
    </aside>
  );
}
