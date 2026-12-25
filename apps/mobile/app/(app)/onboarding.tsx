import {
  ApiError,
  BRAND,
  DEFAULT_TIMEZONE,
  queryKeys,
  type RegisterBusinessInput,
  registerBusinessSchema,
} from '@appointly/shared';
import { errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Body, Button, Field, Notice, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { localized } from '@/lib/i18n';
import { useCopy } from '@/providers/locale';

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export default function Onboarding() {
  const t = useCopy();
  const qc = useQueryClient();
  const { control, handleSubmit, setError } = useForm<RegisterBusinessInput>({
    resolver: localized(zodResolver(registerBusinessSchema), t),
    defaultValues: { businessName: '', username: '', address: '', timezone: deviceTimeZone() },
  });
  const username = useWatch({ control, name: 'username' });
  const mutation = useMutation({
    mutationFn: (values: RegisterBusinessInput) => api.call('auth.registerBusiness', { body: values }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.me() });
      router.replace('/');
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'USERNAME_TAKEN')
        setError('username', { message: errorCopy('USERNAME_TAKEN', t) });
    },
  });
  const apiError =
    mutation.error instanceof ApiError && mutation.error.code !== 'USERNAME_TAKEN' ? mutation.error : null;

  const text = (
    name: keyof RegisterBusinessInput,
    label: string,
    extra: Partial<Parameters<typeof Field>[0]> = {},
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field
          label={label}
          value={field.value ?? ''}
          onChangeText={(v) => {
            field.onChange(name === 'phone' && v.trim() === '' ? undefined : v);
          }}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          {...extra}
        />
      )}
    />
  );

  return (
    <Screen title={t.onboarding.title}>
      <Body>{t.onboarding.hint}</Body>
      {apiError ? <Notice tone="error">{errorCopy(apiError.code, t)}</Notice> : null}
      {text('businessName', t.onboarding.businessName)}
      {text('username', t.onboarding.username, {
        autoCapitalize: 'none',
        autoCorrect: false,
        hint: format(t.onboarding.usernameHint, {
          url: `${BRAND.domain}/book/${username || t.onboarding.slugPlaceholder}`,
        }),
      })}
      {text('address', t.onboarding.address)}
      {text('phone', t.onboarding.phone, { keyboardType: 'phone-pad' })}
      {text('timezone', t.onboarding.timezone, { autoCapitalize: 'none' })}
      <Button
        label={t.onboarding.cta}
        busy={mutation.isPending}
        onPress={() =>
          void handleSubmit((v) => {
            mutation.mutate(v);
          })()
        }
      />
    </Screen>
  );
}
