'use client';

import {
  type MyProfileFormOutput,
  myProfileFormSchema,
  type MyProfileFormValues,
  type Staff,
  toMyStaffUpdate,
} from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { PhotoField } from '@/components/admin/PhotoField';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

import { usePortal, usePortalQuery, usePortalWrite } from './PortalContext';

export function ProfileTab({ email }: { email: string | null }) {
  const t = useCopy();
  const me = usePortalQuery('me', (s) => s.me);
  return (
    <section aria-labelledby="profile-title" className="flex flex-col gap-3">
      <div>
        <h2 id="profile-title" className="text-2xl">
          {t.portal.profile.title}
        </h2>
        {email ? <p className="text-ink-2">{format(t.portal.profile.signedInAs, { email })}</p> : null}
      </div>
      <ApiErrorNotice error={me.error} retry />
      {me.data ? <ProfileForm me={me.data} /> : <p className="text-ink-3">{t.common.loading}</p>}
    </section>
  );
}

function ProfileForm({ me }: { me: Staff }) {
  const t = useCopy();
  const { source, say } = usePortal();
  const form = useForm<MyProfileFormValues, unknown, MyProfileFormOutput>({
    resolver: localized(zodResolver(myProfileFormSchema), t),
    defaultValues: {
      displayName: me.displayName,
      role: me.role ?? '',
      email: me.email ?? '',
      phone: me.phone ?? '',
      bio: me.bio ?? '',
    },
  });
  const errors = form.formState.errors;
  const save = usePortalWrite(
    'me',
    (s, v: MyProfileFormOutput) => s.updateMe(toMyStaffUpdate(v)),
    () => t.portal.profile.saved,
  );
  const qc = useQueryClient();
  const photoSaved = async () => {
    await Promise.all(source.affected('me').map((queryKey) => qc.invalidateQueries({ queryKey })));
    say(
      source.preview
        ? `${t.portal.profile.photoSaved} ${t.portal.preview.notSaved}`
        : t.portal.profile.photoSaved,
    );
  };

  return (
    <div className="rounded-card border-border bg-card flex flex-col gap-4 border p-4">
      <PhotoField
        name={me.displayName}
        color={me.color}
        photoUrl={me.photoUrl}
        onUpload={async (jpeg) => {
          const url = await source.uploadPhoto(jpeg);
          await photoSaved();
          return url;
        }}
        onClear={async () => {
          await source.clearPhoto();
          await photoSaved();
        }}
      />
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          void form.handleSubmit((v) => {
            save.mutate(v);
          })(e);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label={t.staff.form.name}
            error={errors.displayName?.message}
            {...form.register('displayName')}
          />
          <TextField label={t.staff.form.role} error={errors.role?.message} {...form.register('role')} />
          <TextField
            label={t.staff.form.email}
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...form.register('email')}
          />
          <TextField
            label={t.staff.form.phone}
            type="tel"
            autoComplete="tel"
            error={errors.phone?.message}
            {...form.register('phone')}
          />
        </div>
        <TextAreaField label={t.staff.form.bio} error={errors.bio?.message} {...form.register('bio')} />
        <ApiErrorNotice error={save.error} />
        <div>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t.common.loading : t.portal.profile.save}
          </Button>
        </div>
      </form>
    </div>
  );
}
