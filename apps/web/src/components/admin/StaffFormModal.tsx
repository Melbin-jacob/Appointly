'use client';

import {
  queryKeys,
  type Staff,
  type StaffFormOutput,
  staffFormSchema,
  type StaffFormValues,
  toStaffUpdate,
} from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { light } from '@appointly/ui-tokens';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef } from 'react';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { PhotoField } from '@/components/admin/PhotoField';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';
import { uploadSigned } from '@/lib/photo-upload';

interface Props {
  businessId: string;
  /** Edit this member; omitted → add a listed member (no login). */
  staff?: Staff;
  onClose: () => void;
}

/**
 * Add / edit a team member (PRD §2.3). Add creates a listed member who answers nothing themselves; edit
 * covers profile, calendar colour and photo. Native modal <dialog>: Esc closes, focus returns.
 */
export function StaffFormModal({ businessId, staff, onClose }: Props) {
  const t = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = () => dialog.current?.close();
  const qc = useQueryClient();
  const staffKey = queryKeys.staff(businessId);
  const titleId = useId();

  const form = useForm<StaffFormValues, unknown, StaffFormOutput>({
    resolver: localized(zodResolver(staffFormSchema), t),
    defaultValues: {
      displayName: staff?.displayName ?? '',
      role: staff?.role ?? '',
      email: staff?.email ?? '',
      phone: staff?.phone ?? '',
      bio: staff?.bio ?? '',
      color: staff?.color ?? light.gold,
    },
  });
  const errors = form.formState.errors;

  const save = useMutation({
    mutationFn: async (v: StaffFormOutput) => {
      if (staff) {
        await api.call('staff.update', { params: { id: staff.id }, body: toStaffUpdate(v), businessId });
      } else {
        await api.call('staff.create', {
          body: { displayName: v.displayName, role: v.role, color: v.color },
          businessId,
        });
      }
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: staffKey });
      close();
    },
  });

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="bg-card text-ink rounded-card m-auto max-h-[min(100dvh,56rem)] w-[min(32rem,100vw)] max-w-none p-0 backdrop:bg-black/50 open:flex open:flex-col"
    >
      <div className="border-border flex items-center gap-3 border-b p-4">
        <h2 id={titleId} className="min-w-0 flex-1 text-2xl [overflow-wrap:anywhere]">
          {staff ? format(t.staff.form.editTitle, { name: staff.displayName }) : t.staff.form.addTitle}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t.staff.form.close}
          className="rounded-control flex size-11 shrink-0 items-center justify-center text-xl hover:bg-black/5"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      <form
        noValidate
        onSubmit={(e) => {
          void form.handleSubmit((v) => {
            save.mutate(v);
          })(e);
        }}
        className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4"
      >
        {staff ? null : <p className="text-ink-3 text-sm">{t.staff.form.addHint}</p>}
        {staff ? (
          <PhotoField
            name={staff.displayName}
            color={staff.color}
            photoUrl={staff.photoUrl}
            onUpload={async (jpeg) => {
              const signed = await api.call('staff.photoUpload', {
                params: { id: staff.id },
                body: { contentType: 'image/jpeg', size: jpeg.size },
                businessId,
              });
              const url = await uploadSigned('staff-photos', signed, jpeg);
              await api.call('staff.update', {
                params: { id: staff.id },
                body: { photoUrl: url },
                businessId,
              });
              await qc.invalidateQueries({ queryKey: staffKey });
              return url;
            }}
            onClear={async () => {
              await api.call('staff.update', {
                params: { id: staff.id },
                body: { photoUrl: null },
                businessId,
              });
              await qc.invalidateQueries({ queryKey: staffKey });
            }}
          />
        ) : null}
        <TextField
          label={t.staff.form.name}
          placeholder={t.staff.inviteModal.namePlaceholder}
          error={errors.displayName?.message}
          {...form.register('displayName')}
        />
        <TextField
          label={t.staff.form.role}
          placeholder={t.staff.inviteModal.rolePlaceholder}
          error={errors.role?.message}
          {...form.register('role')}
        />
        {staff ? (
          <>
            <TextField
              label={t.staff.form.email}
              type="email"
              autoComplete="off"
              error={errors.email?.message}
              {...form.register('email')}
            />
            <TextField
              label={t.staff.form.phone}
              type="tel"
              autoComplete="off"
              error={errors.phone?.message}
              {...form.register('phone')}
            />
            <TextAreaField label={t.staff.form.bio} error={errors.bio?.message} {...form.register('bio')} />
          </>
        ) : null}
        <ColorField error={errors.color?.message} {...form.register('color')} />
        <ApiErrorNotice error={save.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            {t.staff.form.cancel}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t.common.loading : t.staff.form.save}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { error?: string | undefined };

function ColorField({ error, ref, ...props }: FieldProps & { ref?: React.Ref<HTMLInputElement> }) {
  const t = useCopy();
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-ink-2 font-medium">
        {t.staff.form.color}
      </label>
      <input
        ref={ref}
        id={id}
        type="color"
        aria-invalid={error ? true : undefined}
        className="rounded-control border-border bg-card h-11 w-20 border p-1"
        {...props}
      />
      {error ? (
        <p className="text-rose text-sm" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
