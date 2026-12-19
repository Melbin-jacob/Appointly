'use client';

import {
  type MyProfileFormOutput,
  myProfileFormSchema,
  type MyProfileFormValues,
  type Staff,
  toMyStaffUpdate,
} from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { PhotoField } from '@/components/admin/PhotoField';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';

import { usePortal, usePortalQuery, usePortalWrite } from './PortalContext';

export function ProfileTab({ email }: { email: string | null }) {
  const me = usePortalQuery('me', (s) => s.me);
  return (
    <section aria-labelledby="profile-title" className="flex flex-col gap-3">
      <div>
        <h2 id="profile-title" className="text-2xl">
          {en.portal.profile.title}
        </h2>
        {email ? <p className="text-ink-2">{format(en.portal.profile.signedInAs, { email })}</p> : null}
      </div>
      <ApiErrorNotice error={me.error} onRetry={() => void me.refetch()} />
      {me.data ? <ProfileForm me={me.data} /> : <p className="text-ink-3">{en.common.loading}</p>}
    </section>
  );
}

function ProfileForm({ me }: { me: Staff }) {
  const { source, say } = usePortal();
  const form = useForm<MyProfileFormValues, unknown, MyProfileFormOutput>({
    resolver: zodResolver(myProfileFormSchema),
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
    () => en.portal.profile.saved,
  );
  const qc = useQueryClient();
  const photoSaved = async () => {
    await Promise.all(source.affected('me').map((queryKey) => qc.invalidateQueries({ queryKey })));
    say(
      source.preview
        ? `${en.portal.profile.photoSaved} ${en.portal.preview.notSaved}`
        : en.portal.profile.photoSaved,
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
            label={en.staff.form.name}
            error={errors.displayName?.message}
            {...form.register('displayName')}
          />
          <TextField label={en.staff.form.role} error={errors.role?.message} {...form.register('role')} />
          <TextField
            label={en.staff.form.email}
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...form.register('email')}
          />
          <TextField
            label={en.staff.form.phone}
            type="tel"
            autoComplete="tel"
            error={errors.phone?.message}
            {...form.register('phone')}
          />
        </div>
        <TextAreaField label={en.staff.form.bio} error={errors.bio?.message} {...form.register('bio')} />
        <ApiErrorNotice error={save.error} />
        <div>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? en.common.loading : en.portal.profile.save}
          </Button>
        </div>
      </form>
    </div>
  );
}
