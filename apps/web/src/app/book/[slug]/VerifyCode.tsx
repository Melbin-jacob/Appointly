'use client';

import { type BookingCodeForm, bookingCodeFormSchema } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Turnstile } from '@/components/book/Turnstile';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

/** Without a Turnstile site key (local dev, tests) the server skips the check; any token will do. */
const NO_CAPTCHA_TOKEN = 'no-captcha';

export const card = 'rounded-card border-border bg-card shadow-card flex flex-col gap-4 border p-4 sm:p-6';

/** Turnstile when configured; otherwise a placeholder token (the server skips the check outside production). */
export function useCaptcha(siteKey: string | null) {
  const t = useCopy();
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  return {
    token: siteKey ? token : NO_CAPTCHA_TOKEN,
    widget: siteKey ? (
      <div className="flex flex-col gap-1">
        <span className="text-ink-3 text-sm">{t.book.captcha}</span>
        <Turnstile siteKey={siteKey} onToken={setToken} resetKey={resetKey} />
      </div>
    ) : null,
    /** A token is single use: ask for a new one after sending it. */
    used: () => {
      if (siteKey) setResetKey((k) => k + 1);
    },
  };
}

/** The emailed one-time code (D-14); a good code yields a verification token for the request it unlocks. */
export function CodeStep({
  email,
  slug,
  headingRef,
  busy,
  submitError,
  turnstileSiteKey,
  submitLabel,
  onToken,
}: {
  email: string;
  slug: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  /** The request the code unlocks is being sent. */
  busy: boolean;
  /** Its error, when the visitor can fix it here; slot / verification problems move the flow back instead. */
  submitError: unknown;
  turnstileSiteKey: string | null;
  submitLabel?: string;
  onToken: (verificationToken: string) => void;
}) {
  const t = useCopy();
  const submitLabelText = submitLabel ?? t.book.submit;
  const form = useForm<BookingCodeForm>({
    resolver: localized(zodResolver(bookingCodeFormSchema), t),
    defaultValues: { code: '' },
  });
  const check = useMutation({
    mutationFn: (code: string) =>
      api.call('public.verifyCheck', { body: { businessSlug: slug, email, code } }),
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
  const failure = check.error ?? resend.error ?? submitError;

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
        {t.book.codeTitle}
      </h2>
      <p className="[overflow-wrap:anywhere]">{format(t.book.codeSent, { email })}</p>
      <TextField
        label={t.book.code}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        error={form.formState.errors.code?.message}
        {...form.register('code')}
      />
      <ApiErrorNotice error={failure} />
      <p role="status" className="text-success font-semibold empty:hidden">
        {resend.isSuccess ? t.book.resent : ''}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={check.isPending || busy}>
          {check.isPending || busy ? t.common.loading : submitLabelText}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={resend.isPending || !captcha.token}
          onClick={() => {
            if (captcha.token) resend.mutate(captcha.token);
          }}
        >
          {t.book.resend}
        </Button>
      </div>
      {captcha.widget}
    </form>
  );
}
