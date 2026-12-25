'use client';

import {
  ApiError,
  BRAND,
  DEFAULT_TIMEZONE,
  type RegisterBusinessInput,
  registerBusinessSchema,
} from '@appointly/shared';
import { errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function OnboardingForm() {
  const t = useCopy();
  const router = useRouter();
  const { register, handleSubmit, formState, setError, control } = useForm<RegisterBusinessInput>({
    resolver: localized(zodResolver(registerBusinessSchema), t),
    defaultValues: { timezone: browserTimeZone() },
  });
  const mutation = useMutation({
    mutationFn: (values: RegisterBusinessInput) => api.call('auth.registerBusiness', { body: values }),
    onSuccess: () => {
      router.replace('/admin/setup');
      router.refresh();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'USERNAME_TAKEN')
        setError('username', { message: errorCopy('USERNAME_TAKEN', t) });
    },
  });

  const username = useWatch({ control, name: 'username' });
  const apiError =
    mutation.error instanceof ApiError && mutation.error.code !== 'USERNAME_TAKEN' ? mutation.error : null;

  return (
    <AuthCard title={t.onboarding.title}>
      <form
        onSubmit={(e) => {
          void handleSubmit((v) => {
            mutation.mutate(v);
          })(e);
        }}
        noValidate
        className="flex flex-col gap-4"
      >
        <p className="text-ink-2">{t.onboarding.hint}</p>
        {apiError ? <Notice tone="error">{errorCopy(apiError.code, t)}</Notice> : null}
        <TextField
          label={t.onboarding.businessName}
          autoComplete="organization"
          error={formState.errors.businessName?.message}
          {...register('businessName')}
        />
        <TextField
          label={t.onboarding.username}
          autoCapitalize="none"
          spellCheck={false}
          hint={format(t.onboarding.usernameHint, {
            url: `${BRAND.domain}/book/${username || t.onboarding.slugPlaceholder}`,
          })}
          error={formState.errors.username?.message}
          {...register('username')}
        />
        <TextField
          label={t.onboarding.address}
          autoComplete="street-address"
          error={formState.errors.address?.message}
          {...register('address')}
        />
        <TextField
          label={t.onboarding.phone}
          type="tel"
          autoComplete="tel"
          error={formState.errors.phone?.message}
          {...register('phone', { setValueAs: (v: string) => (v.trim() === '' ? undefined : v) })}
        />
        <TextField
          label={t.onboarding.timezone}
          error={formState.errors.timezone?.message}
          {...register('timezone')}
        />
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? t.common.loading : t.onboarding.cta}
        </Button>
      </form>
    </AuthCard>
  );
}
