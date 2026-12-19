'use client';

import {
  ApiError,
  queryKeys,
  type Staff,
  type StaffFormOutput,
  staffFormSchema,
  type StaffFormValues,
  toStaffUpdate,
} from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { light } from '@appointly/ui-tokens';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { StaffAvatar } from '@/components/admin/StaffAvatar';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { resizeToJpeg, uploadSigned } from '@/lib/photo-upload';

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
    resolver: zodResolver(staffFormSchema),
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
          {staff ? format(en.staff.form.editTitle, { name: staff.displayName }) : en.staff.form.addTitle}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={en.staff.form.close}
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
        {staff ? null : <p className="text-ink-3 text-sm">{en.staff.form.addHint}</p>}
        {staff ? <PhotoField businessId={businessId} staff={staff} /> : null}
        <TextField
          label={en.staff.form.name}
          placeholder={en.staff.inviteModal.namePlaceholder}
          error={errors.displayName?.message}
          {...form.register('displayName')}
        />
        <TextField
          label={en.staff.form.role}
          placeholder={en.staff.inviteModal.rolePlaceholder}
          error={errors.role?.message}
          {...form.register('role')}
        />
        {staff ? (
          <>
            <TextField
              label={en.staff.form.email}
              type="email"
              autoComplete="off"
              error={errors.email?.message}
              {...form.register('email')}
            />
            <TextField
              label={en.staff.form.phone}
              type="tel"
              autoComplete="off"
              error={errors.phone?.message}
              {...form.register('phone')}
            />
            <BioField error={errors.bio?.message} {...form.register('bio')} />
          </>
        ) : null}
        <ColorField error={errors.color?.message} {...form.register('color')} />
        <ApiErrorNotice error={save.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            {en.staff.form.cancel}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? en.common.loading : en.staff.form.save}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { error?: string | undefined };

function ColorField({ error, ref, ...props }: FieldProps & { ref?: React.Ref<HTMLInputElement> }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-ink-2 font-medium">
        {en.staff.form.color}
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

function BioField({
  error,
  ref,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  error?: string | undefined;
  ref?: React.Ref<HTMLTextAreaElement>;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-ink-2 font-medium">
        {en.staff.form.bio}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        className="rounded-control border-border bg-card text-ink aria-invalid:border-rose border px-3 py-2 text-base"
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

/** Photo: resized to a 256 px JPEG in the browser, uploaded to a signed URL, then saved on the profile. */
function PhotoField({ businessId, staff }: { businessId: string; staff: Staff }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [photoUrl, setPhotoUrl] = useState(staff.photoUrl);

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const blob = await resizeToJpeg(file);
      const signed = await api.call('staff.photoUpload', {
        params: { id: staff.id },
        body: { contentType: 'image/jpeg', size: blob.size },
        businessId,
      });
      const url = await uploadSigned('staff-photos', signed, blob);
      await api.call('staff.update', { params: { id: staff.id }, body: { photoUrl: url }, businessId });
      return url;
    },
    onSuccess: (url) => {
      setPhotoUrl(url);
      return qc.invalidateQueries({ queryKey: queryKeys.staff(businessId) });
    },
  });
  const clear = useMutation({
    mutationFn: () =>
      api.call('staff.update', { params: { id: staff.id }, body: { photoUrl: null }, businessId }),
    onSuccess: () => {
      setPhotoUrl(null);
      return qc.invalidateQueries({ queryKey: queryKeys.staff(businessId) });
    },
  });
  const busy = upload.isPending || clear.isPending;
  // Decode/canvas/storage failures are not ApiErrors: show friendly copy instead of a raw message.
  const decodeFailed = upload.error !== null && !(upload.error instanceof ApiError);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-ink-2 mb-1 font-medium">{en.staff.form.photo}</legend>
      <div className="flex flex-wrap items-center gap-3">
        <StaffAvatar name={staff.displayName} color={staff.color} photoUrl={photoUrl} size="lg" />
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={en.staff.form.choosePhoto}
          aria-describedby={hintId}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) upload.mutate(file);
          }}
        />
        <Button type="button" variant="ghost" disabled={busy} onClick={() => input.current?.click()}>
          {upload.isPending ? en.staff.form.uploading : en.staff.form.choosePhoto}
        </Button>
        {photoUrl ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              clear.mutate();
            }}
          >
            {en.staff.form.removePhoto}
          </Button>
        ) : null}
      </div>
      <p id={hintId} className="text-ink-3 text-sm">
        {en.staff.form.photoHint}
      </p>
      {decodeFailed ? (
        <Notice tone="error">{en.staff.form.photoError}</Notice>
      ) : (
        <ApiErrorNotice error={upload.error ?? clear.error} />
      )}
    </fieldset>
  );
}
