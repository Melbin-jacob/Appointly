'use client';

import { type UpdatePasswordInput, updatePasswordSchema } from '@appointly/shared';
import { authErrorMessage } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { AuthCard } from '@/components/auth-card';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';
import { supabaseBrowser } from '@/lib/supabase-browser';

/** Reached from the recovery email via /auth/confirm, which has already established a session. */
export default function UpdatePasswordPage() {
  const t = useCopy();
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<UpdatePasswordInput>({
    resolver: localized(zodResolver(updatePasswordSchema), t),
  });

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    if (error) {
      setFormError(authErrorMessage(error, t));
      return;
    }
    router.replace('/admin');
    router.refresh();
  });

  return (
    <AuthCard title={t.auth.updatePasswordTitle}>
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
        {formError ? <Notice tone="error">{formError}</Notice> : null}
        <TextField
          label={t.auth.newPassword}
          type="password"
          autoComplete="new-password"
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" disabled={formState.isSubmitting}>
          {t.auth.updatePasswordCta}
        </Button>
      </form>
    </AuthCard>
  );
}
