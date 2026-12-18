'use client';

import { type RequestPasswordResetInput, requestPasswordResetSchema } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { authErrorMessage } from '@/lib/auth-errors';
import { publicEnv } from '@/lib/public-env';
import { supabaseBrowser } from '@/lib/supabase-browser';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<RequestPasswordResetInput>({
    resolver: zodResolver(requestPasswordResetSchema),
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, {
      redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/confirm?next=/update-password`,
    });
    // Same message whether or not the account exists; only rate limits are surfaced.
    if (error && error.status === 429) setFormError(authErrorMessage(error));
    else setSent(true);
  });

  return (
    <AuthCard
      title={en.auth.resetTitle}
      footer={
        <Link href="/login" className="underline">
          {en.auth.haveAccount}
        </Link>
      }
    >
      {sent ? (
        <Notice tone="success">{en.auth.resetSent}</Notice>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
          <p className="text-ink-2">{en.auth.resetHint}</p>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <TextField
            label={en.auth.email}
            type="email"
            autoComplete="email"
            error={formState.errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" disabled={formState.isSubmitting}>
            {en.auth.resetCta}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
