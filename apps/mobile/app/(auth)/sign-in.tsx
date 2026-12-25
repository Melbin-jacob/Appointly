import { type SignInInput, signInSchema } from '@appointly/shared';
import { authErrorMessage } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { LanguagePicker } from '@/components/LanguagePicker';
import { Button, Field, Notice, Screen } from '@/components/ui';
import { localized } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useCopy, useLocaleChoice } from '@/providers/locale';

export default function SignIn() {
  const t = useCopy();
  const { syncAccount } = useLocaleChoice();
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<SignInInput>({
    resolver: localized(zodResolver(signInSchema), t),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const { data, error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      setFormError(authErrorMessage(error, t));
      return;
    }
    await syncAccount(data.user.user_metadata);
    // Success: AuthProvider sees the session and (auth)/_layout redirects into the app.
  });

  return (
    <Screen title={t.auth.signInTitle}>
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
            textContentType="emailAddress"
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
            autoComplete="current-password"
            textContentType="password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
          />
        )}
      />
      <Button label={t.auth.signInCta} busy={formState.isSubmitting} onPress={() => void submit()} />
      <Link href="/forgot-password">{t.auth.forgotPassword}</Link>
      <Link href="/sign-up">{t.auth.noAccount}</Link>
      <LanguagePicker />
    </Screen>
  );
}
