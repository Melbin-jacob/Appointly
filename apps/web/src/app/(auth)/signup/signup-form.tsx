'use client';

import { type SignUpInput, signUpSchema } from '@appointly/shared';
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
import { formatNodes } from '@/lib/format-nodes';
import { isJoinPath, rememberJoinReturn } from '@/lib/join-return';
import { publicEnv } from '@/lib/public-env';
import { supabaseBrowser } from '@/lib/supabase-browser';

export function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  // Only an invite join path is carried through sign-up; everyone else continues to onboarding.
  const next = params.get('next');
  const joinPath = isJoinPath(next) ? next : null;
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: params.get('email')?.slice(0, 254) ?? '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    if (joinPath) rememberJoinReturn(joinPath);
    const { error } = await supabaseBrowser().auth.signUp({
      ...values,
      options: { emailRedirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/confirm?next=/onboarding` },
    });
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    // Supabase answers the same way for new and existing emails (no account enumeration).
    router.push(`/check-email?email=${encodeURIComponent(values.email)}`);
  });

  return (
    <AuthCard
      title={en.auth.signUpTitle}
      footer={
        <Link
          href={joinPath ? `/login?next=${encodeURIComponent(joinPath)}` : '/login'}
          className="underline"
        >
          {en.auth.haveAccount}
        </Link>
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
          autoComplete="new-password"
          hint="At least 10 characters, with letters and numbers."
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <p className="text-ink-2 text-sm">
          {formatNodes(en.legal.agreeSignup, {
            terms: (
              <Link href="/legal/terms" className="text-gold-text underline">
                {en.legal.termsLink}
              </Link>
            ),
            privacy: (
              <Link href="/legal/privacy" className="text-gold-text underline">
                {en.legal.privacyLink}
              </Link>
            ),
          })}
        </p>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? en.common.loading : en.auth.signUpCta}
        </Button>
      </form>
    </AuthCard>
  );
}
