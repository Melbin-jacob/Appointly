import { type SignUpInput, signUpSchema } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Button, Field, Notice, Screen } from '@/components/ui';
import { authErrorMessage } from '@/lib/auth-errors';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export default function SignUp() {
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await supabase.auth.signUp({
      ...values,
      // The confirmation link opens the web app; the user then signs in here.
      options: { emailRedirectTo: `${env.EXPO_PUBLIC_APP_URL}/auth/confirm?next=/onboarding` },
    });
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    router.replace({ pathname: '/check-email', params: { email: values.email } });
  });

  return (
    <Screen title={en.auth.signUpTitle}>
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <Field
            label={en.auth.email}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <Field
            label={en.auth.password}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            hint="At least 10 characters, with letters and numbers."
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
          />
        )}
      />
      <Button label={en.auth.signUpCta} busy={formState.isSubmitting} onPress={() => void submit()} />
      <Link href="/sign-in">{en.auth.haveAccount}</Link>
    </Screen>
  );
}
