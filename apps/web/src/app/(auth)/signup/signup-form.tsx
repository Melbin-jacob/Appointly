'use client';

import { type SignUpInput, signUpSchema } from '@appointly/shared';
import { authErrorMessage } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { formatNodes } from '@/lib/format-nodes';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';
import { isJoinPath, rememberJoinReturn } from '@/lib/join-return';
import { publicEnv } from '@/lib/public-env';
import { supabaseBrowser } from '@/lib/supabase-browser';

export function SignupForm() {
  const t = useCopy();
  const router = useRouter();
  const params = useSearchParams();
  // Only an invite join path is carried through sign-up; everyone else continues to onboarding.
  const next = params.get('next');
  const joinPath = isJoinPath(next) ? next : null;
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<SignUpInput>({
    resolver: localized(zodResolver(signUpSchema), t),
    defaultValues: { email: params.get('email')?.slice(0, 254) ?? '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    if (joinPath) rememberJoinReturn(joinPath);
    const { error } = await supabaseBrowser().auth.signUp({
      ...values,
      options: {
        emailRedirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/confirm?next=/onboarding`,
        // The language the account uses for its emails, starting with the confirmation (D-19).
        data: { locale: t.locale },
      },
    });
    if (error) {
      setFormError(authErrorMessage(error, t));
      return;
    }
    // Supabase answers the same way for new and existing emails (no account enumeration).
    router.push(`/check-email?email=${encodeURIComponent(values.email)}`);
  });

  return (
    <AuthCard
      title={t.auth.signUpTitle}
      footer={
        <Link
          href={joinPath ? `/login?next=${encodeURIComponent(joinPath)}` : '/login'}
          className="underline"
        >
          {t.auth.haveAccount}
        </Link>
      }
    >
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
        {formError ? <Notice tone="error">{formError}</Notice> : null}
        <TextField
          label={t.auth.email}
          type="email"
          autoComplete="email"
          error={formState.errors.email?.message}
          {...register('email')}
        />
        <TextField
          label={t.auth.password}
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters, with letters and numbers."
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <p className="text-ink-2 text-sm">
          {formatNodes(t.legal.agreeSignup, {
            terms: (
              <Link href="/legal/terms" className="text-gold-text underline">
                {t.legal.termsLink}
              </Link>
            ),
            privacy: (
              <Link href="/legal/privacy" className="text-gold-text underline">
                {t.legal.privacyLink}
              </Link>
            ),
          })}
        </p>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? t.common.loading : t.auth.signUpCta}
        </Button>
      </form>
    </AuthCard>
  );
}
