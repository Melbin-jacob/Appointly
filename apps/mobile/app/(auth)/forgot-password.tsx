import { type RequestPasswordResetInput, requestPasswordResetSchema } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Body, Button, Field, Notice, Screen } from '@/components/ui';
import { authErrorMessage } from '@/lib/auth-errors';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<RequestPasswordResetInput>({
    resolver: zodResolver(requestPasswordResetSchema),
    defaultValues: { email: '' },
  });

  const submit = handleSubmit(async ({ email }) => {
    setFormError(null);
    // The reset link opens the web app's update-password page.
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${env.EXPO_PUBLIC_APP_URL}/auth/confirm?next=/update-password`,
    });
    if (error && error.status === 429) setFormError(authErrorMessage(error));
    else setSent(true);
  });

  return (
    <Screen title={en.auth.resetTitle}>
      {sent ? (
        <Notice tone="success">{en.auth.resetSent}</Notice>
      ) : (
        <>
          <Body>{en.auth.resetHint}</Body>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <Controller
            control={control}
            name="email"
            render={({ field, fieldState }) => (
              <Field
                label={en.auth.email}
                autoCapitalize="none"
                keyboardType="email-address"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
          <Button label={en.auth.resetCta} busy={formState.isSubmitting} onPress={() => void submit()} />
        </>
      )}
      <Link href="/sign-in">{en.auth.haveAccount}</Link>
    </Screen>
  );
}
