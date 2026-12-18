import {
  ApiError,
  BRAND,
  DEFAULT_TIMEZONE,
  queryKeys,
  type RegisterBusinessInput,
  registerBusinessResponseSchema,
  registerBusinessSchema,
} from '@appointly/shared';
import { en, errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Body, Button, Field, Notice, Screen } from '@/components/ui';
import { api } from '@/lib/api';

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export default function Onboarding() {
  const qc = useQueryClient();
  const { control, handleSubmit, setError } = useForm<RegisterBusinessInput>({
    resolver: zodResolver(registerBusinessSchema),
    defaultValues: { businessName: '', username: '', address: '', timezone: deviceTimeZone() },
  });
  const username = useWatch({ control, name: 'username' });
  const mutation = useMutation({
    mutationFn: (values: RegisterBusinessInput) =>
      api.request('/auth/register-business', registerBusinessResponseSchema, {
        method: 'POST',
        body: values,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: queryKeys.me() });
      router.replace('/');
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'USERNAME_TAKEN')
        setError('username', { message: errorCopy('USERNAME_TAKEN') });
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
    <Screen title={en.onboarding.title}>
      <Body>{en.onboarding.hint}</Body>
      {apiError ? <Notice tone="error">{errorCopy(apiError.code)}</Notice> : null}
      {text('businessName', en.onboarding.businessName)}
      {text('username', en.onboarding.username, {
        autoCapitalize: 'none',
        autoCorrect: false,
        hint: format(en.onboarding.usernameHint, { url: `${BRAND.domain}/book/${username || 'your-shop'}` }),
      })}
      {text('address', en.onboarding.address)}
      {text('phone', en.onboarding.phone, { keyboardType: 'phone-pad' })}
      {text('timezone', en.onboarding.timezone, { autoCapitalize: 'none' })}
      <Button
        label={en.onboarding.cta}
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
