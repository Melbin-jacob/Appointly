'use client';

import { type SignInInput, signInSchema } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { authErrorMessage } from '@/lib/auth-errors';
import { isJoinPath } from '@/lib/join-return';
import { safeNext } from '@/lib/safe-next';
import { supabaseBrowser } from '@/lib/supabase-browser';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [formError, setFormError] = useState<string | null>(
    params.get('error') === 'link' ? en.auth.linkInvalid : null,
  );
  const { register, handleSubmit, formState } = useForm<SignInInput>({ resolver: zodResolver(signInSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await supabaseBrowser().auth.signInWithPassword(values);
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    router.replace(safeNext(params.get('next')) as '/admin');
    router.refresh();
  });

  return (
    <AuthCard
      title={en.auth.signInTitle}
      footer={
        <>
          <Link href="/forgot-password" className="text-gold-text underline">
            {en.auth.forgotPassword}
          </Link>
          <Link
            href={
              isJoinPath(params.get('next'))
                ? `/signup?next=${encodeURIComponent(params.get('next') ?? '')}`
                : '/signup'
            }
            className="underline"
          >
            {en.auth.noAccount}
          </Link>
        </>
      }
    >
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
        {formError ? <Notice tone="error">{formError}</Notice> : null}
        <TextField
          label={en.auth.email}
          type="email"
          autoComplete="email"
          error={formState.errors.email?.message}
          {...register('email')}
        />
        <TextField
          label={en.auth.password}
          type="password"
          autoComplete="current-password"
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? en.common.loading : en.auth.signInCta}
        </Button>
      </form>
    </AuthCard>
  );
}
