'use client';

import {
  ApiError,
  type PublicBusiness,
  toPublicWaitlist,
  type WaitlistFormOutput,
  waitlistFormSchema,
  type WaitlistFormValues,
} from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

import { card, CodeStep, useCaptcha } from './VerifyCode';

export interface Verified {
  email: string;
  token: string;
}

/**
 * "Join the waitlist" from a fully booked day: contact details and the dates wanted, the same emailed code
 * as a booking (a code already checked in this visit is reused), then `public.joinWaitlist`. The owner
 * sees the entry under Waitlist and gets in touch; nothing is booked or held.
 */
export function WaitlistForm({
  pub,
  serviceId,
  staffId,
  date,
  today,
  verified,
  onVerified,
  turnstileSiteKey,
  headingRef,
  onBack,
}: {
  pub: PublicBusiness;
  serviceId: string;
  /** Undefined = anyone. */
  staffId: string | undefined;
  date: string;
  today: string;
  verified: Verified | null;
  onVerified: (v: Verified | null) => void;
  turnstileSiteKey: string | null;
  /** The flow's heading ref: focus moves to this form's heading when it opens and between its stages. */
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onBack: () => void;
}) {
  const t = useCopy();
  const b = pub.business;
  const [stage, setStage] = useState<'form' | 'code' | 'done'>('form');
  const [values, setValues] = useState<WaitlistFormOutput | null>(null);
  const heading = headingRef;
  const first = useRef(true);
  useEffect(() => {
    // Between stages only: the flow already focused the form's heading when it opened.
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [stage, headingRef]);

  const form = useForm<WaitlistFormValues, unknown, WaitlistFormOutput>({
    resolver: localized(zodResolver(waitlistFormSchema), t),
    defaultValues: { name: '', email: '', phone: '', dateFrom: date, dateTo: '', preferredTime: '' },
  });
  const errors = form.formState.errors;
  const captcha = useCaptcha(turnstileSiteKey);
  const send = useMutation({
    mutationFn: (a: { email: string; token: string }) =>
      api.call('public.verifyStart', {
        body: { businessSlug: b.slug, email: a.email, turnstileToken: a.token },
      }),
    onSettled: captcha.used,
  });
  const join = useMutation({
    mutationFn: (a: { token: string; v: WaitlistFormOutput }) =>
      api.call('public.joinWaitlist', {
        body: toPublicWaitlist({ businessSlug: b.slug, serviceId, staffId, verificationToken: a.token }, a.v),
      }),
    onSuccess: () => {
      setStage('done');
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'VERIFICATION_REQUIRED') {
        onVerified(null);
        setStage('form');
      }
    },
  });

  const service = pub.services.find((s) => s.id === serviceId);
  const staffName = staffId ? (pub.staff.find((s) => s.id === staffId)?.displayName ?? '') : t.book.anyone;

  if (stage === 'done' && values) {
    return (
      <section className={card} aria-labelledby="waitlist-done">
        <h2 id="waitlist-done" ref={heading} tabIndex={-1} className="text-2xl outline-none">
          {t.book.waitlist.doneTitle}
        </h2>
        <p className="[overflow-wrap:anywhere]">
          {format(t.book.waitlist.doneBody, { business: b.name, email: values.email })}
        </p>
        <div>
          <Button type="button" variant="ghost" onClick={onBack}>
            {t.book.waitlist.bookInstead}
          </Button>
        </div>
      </section>
    );
  }

  if (stage === 'code' && values) {
    return (
      <CodeStep
        email={values.email}
        slug={b.slug}
        headingRef={heading}
        busy={join.isPending}
        submitError={
          join.error instanceof ApiError && join.error.code !== 'VERIFICATION_REQUIRED' ? join.error : null
        }
        turnstileSiteKey={turnstileSiteKey}
        submitLabel={t.book.waitlist.submit}
        onToken={(token) => {
          onVerified({ email: values.email.trim().toLowerCase(), token });
          join.mutate({ token, v: values });
        }}
      />
    );
  }

  return (
    <form
      noValidate
      className={card}
      aria-labelledby="waitlist-title"
      onSubmit={(e) => {
        void form.handleSubmit((v) => {
          setValues(v);
          join.reset();
          if (verified?.email === v.email.trim().toLowerCase()) {
            join.mutate({ token: verified.token, v });
            return;
          }
          if (!captcha.token) return;
          send.mutate(
            { email: v.email, token: captcha.token },
            {
              onSuccess: () => {
                setStage('code');
              },
            },
          );
        })(e);
      }}
    >
      <h2 id="waitlist-title" ref={heading} tabIndex={-1} className="text-2xl outline-none">
        {t.book.waitlist.title}
      </h2>
      <p className="font-semibold">
        {format(t.book.waitlist.wants, { service: service?.name ?? '', staff: staffName })}
      </p>
      <p className="text-ink-2">{t.book.waitlist.intro}</p>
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
        hint={t.book.waitlist.emailHint}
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
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t.book.waitlist.from}
          type="date"
          min={today}
          error={errors.dateFrom?.message}
          {...form.register('dateFrom')}
        />
        <TextField
          label={t.book.waitlist.to}
          type="date"
          min={today}
          hint={t.book.waitlist.toHint}
          error={errors.dateTo?.message}
          {...form.register('dateTo')}
        />
      </div>
      <TextField
        label={t.book.waitlist.preferredTime}
        hint={t.book.waitlist.preferredTimeHint}
        maxLength={40}
        error={errors.preferredTime?.message}
        {...form.register('preferredTime')}
      />
      {captcha.widget}
      <ApiErrorNotice error={send.error ?? join.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={send.isPending || join.isPending || !captcha.token}>
          {send.isPending || join.isPending
            ? t.common.loading
            : turnstileSiteKey && !captcha.token
              ? t.book.captchaWait
              : verified
                ? t.book.waitlist.submit
                : t.book.sendCode}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack}>
          {t.book.waitlist.back}
        </Button>
      </div>
    </form>
  );
}
