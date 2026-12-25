import { type RequestPasswordResetInput, requestPasswordResetSchema } from '@appointly/shared';
import { authErrorMessage } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { Body, Button, Field, Notice, Screen } from '@/components/ui';
import { env } from '@/lib/env';
import { localized } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useCopy } from '@/providers/locale';

export default function ForgotPassword() {
  const t = useCopy();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<RequestPasswordResetInput>({
    resolver: localized(zodResolver(requestPasswordResetSchema), t),
    defaultValues: { email: '' },
  });

  const submit = handleSubmit(async ({ email }) => {
    setFormError(null);
    // The reset link opens the web app's update-password page.
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${env.EXPO_PUBLIC_APP_URL}/auth/confirm?next=/update-password`,
    });
    if (error && error.status === 429) setFormError(authErrorMessage(error, t));
    else setSent(true);
  });

  return (
    <Screen title={t.auth.resetTitle}>
      {sent ? (
        <Notice tone="success">{t.auth.resetSent}</Notice>
      ) : (
        <>
          <Body>{t.auth.resetHint}</Body>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <Controller
            control={control}
            name="email"
            render={({ field, fieldState }) => (
              <Field
                label={t.auth.email}
                autoCapitalize="none"
                keyboardType="email-address"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
          <Button label={t.auth.resetCta} busy={formState.isSubmitting} onPress={() => void submit()} />
        </>
      )}
      <Link href="/sign-in">{t.auth.haveAccount}</Link>
    </Screen>
  );
}
