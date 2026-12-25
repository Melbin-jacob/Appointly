'use client';

import { type RequestPasswordResetInput, requestPasswordResetSchema } from '@appointly/shared';
import { authErrorMessage } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';
import { publicEnv } from '@/lib/public-env';
import { supabaseBrowser } from '@/lib/supabase-browser';

export default function ForgotPasswordPage() {
  const t = useCopy();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<RequestPasswordResetInput>({
    resolver: localized(zodResolver(requestPasswordResetSchema), t),
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, {
      redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/confirm?next=/update-password`,
    });
    // Same message whether or not the account exists; only rate limits are surfaced.
    if (error && error.status === 429) setFormError(authErrorMessage(error, t));
    else setSent(true);
  });

  return (
    <AuthCard
      title={t.auth.resetTitle}
      footer={
        <Link href="/login" className="underline">
          {t.auth.haveAccount}
        </Link>
      }
    >
      {sent ? (
        <Notice tone="success">{t.auth.resetSent}</Notice>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
          <p className="text-ink-2">{t.auth.resetHint}</p>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <TextField
            label={t.auth.email}
            type="email"
            autoComplete="email"
            error={formState.errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" disabled={formState.isSubmitting}>
            {t.auth.resetCta}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
