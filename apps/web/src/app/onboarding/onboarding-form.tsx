'use client';

import {
  ApiError,
  BRAND,
  DEFAULT_TIMEZONE,
  type RegisterBusinessInput,
  registerBusinessResponseSchema,
  registerBusinessSchema,
} from '@appointly/shared';
import { en, errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function OnboardingForm() {
  const router = useRouter();
  const { register, handleSubmit, formState, setError, control } = useForm<RegisterBusinessInput>({
    resolver: zodResolver(registerBusinessSchema),
    defaultValues: { timezone: browserTimeZone() },
  });
  const mutation = useMutation({
    mutationFn: (values: RegisterBusinessInput) =>
      api.request('/auth/register-business', registerBusinessResponseSchema, {
        method: 'POST',
        body: values,
      }),
    onSuccess: () => {
      router.replace('/admin');
      router.refresh();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'USERNAME_TAKEN')
        setError('username', { message: errorCopy('USERNAME_TAKEN') });
    },
  });

  const username = useWatch({ control, name: 'username' });
  const apiError =
    mutation.error instanceof ApiError && mutation.error.code !== 'USERNAME_TAKEN' ? mutation.error : null;

  return (
    <AuthCard title={en.onboarding.title}>
      <form
        onSubmit={(e) => {
          void handleSubmit((v) => {
            mutation.mutate(v);
          })(e);
        }}
        noValidate
        className="flex flex-col gap-4"
      >
        <p className="text-ink-2">{en.onboarding.hint}</p>
        {apiError ? <Notice tone="error">{errorCopy(apiError.code)}</Notice> : null}
        <TextField
          label={en.onboarding.businessName}
          autoComplete="organization"
          error={formState.errors.businessName?.message}
          {...register('businessName')}
        />
        <TextField
          label={en.onboarding.username}
          autoCapitalize="none"
          spellCheck={false}
          hint={format(en.onboarding.usernameHint, {
            url: `${BRAND.domain}/book/${username || 'your-shop'}`,
          })}
          error={formState.errors.username?.message}
          {...register('username')}
        />
        <TextField
          label={en.onboarding.address}
          autoComplete="street-address"
          error={formState.errors.address?.message}
          {...register('address')}
        />
        <TextField
          label={en.onboarding.phone}
          type="tel"
          autoComplete="tel"
          error={formState.errors.phone?.message}
          {...register('phone', { setValueAs: (v: string) => (v.trim() === '' ? undefined : v) })}
        />
        <TextField
          label={en.onboarding.timezone}
          error={formState.errors.timezone?.message}
          {...register('timezone')}
        />
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? en.common.loading : en.onboarding.cta}
        </Button>
      </form>
    </AuthCard>
  );
}
