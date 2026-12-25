import { type SignUpInput, signUpSchema } from '@appointly/shared';
import { authErrorMessage } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { LanguagePicker } from '@/components/LanguagePicker';
import { Button, Field, Notice, Screen } from '@/components/ui';
import { env } from '@/lib/env';
import { localized } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useCopy } from '@/providers/locale';

export default function SignUp() {
  const t = useCopy();
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<SignUpInput>({
    resolver: localized(zodResolver(signUpSchema), t),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await supabase.auth.signUp({
      ...values,
      // The confirmation link opens the web app; the user then signs in here.
      // The account keeps this language; Supabase's confirmation email and ours follow it (D-19).
      options: {
        emailRedirectTo: `${env.EXPO_PUBLIC_APP_URL}/auth/confirm?next=/onboarding`,
        data: { locale: t.locale },
      },
    });
    if (error) {
      setFormError(authErrorMessage(error, t));
      return;
    }
    router.replace({ pathname: '/check-email', params: { email: values.email } });
  });

  return (
    <Screen title={t.auth.signUpTitle}>
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <Field
            label={t.auth.email}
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
            label={t.auth.password}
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
      <Button label={t.auth.signUpCta} busy={formState.isSubmitting} onPress={() => void submit()} />
      <Link href="/sign-in">{t.auth.haveAccount}</Link>
      <LanguagePicker />
    </Screen>
  );
}
