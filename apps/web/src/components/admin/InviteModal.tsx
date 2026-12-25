'use client';

import { type CreateInviteInput, createInviteSchema, queryKeys } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef } from 'react';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { InviteLink } from '@/components/admin/InviteLink';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

/** "Invite staff member" (PRD §5.4). The server emails the link; the owner can also copy it or mail it. */
export function InviteModal({
  businessId,
  businessName,
  onClose,
}: {
  businessId: string;
  businessName: string;
  onClose: () => void;
}) {
  const t = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = () => dialog.current?.close();
  const qc = useQueryClient();
  const titleId = useId();

  const form = useForm<CreateInviteInput>({
    resolver: localized(zodResolver(createInviteSchema), t),
    defaultValues: { name: '', email: '' },
  });
  const invite = useMutation({
    mutationFn: (body: CreateInviteInput) => api.call('invites.create', { body, businessId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.invites(businessId) }),
  });
  const errors = form.formState.errors;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="bg-card text-ink rounded-card m-auto max-h-[min(100dvh,56rem)] w-[min(32rem,100vw)] max-w-none p-0 backdrop:bg-black/50 open:flex open:flex-col"
    >
      <div className="border-border flex items-center gap-3 border-b p-4">
        <h2 id={titleId} className="min-w-0 flex-1 text-2xl">
          {t.staff.inviteModal.title}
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
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
        {invite.data ? (
          <>
            <p className="text-lg font-semibold [overflow-wrap:anywhere]" role="status">
              {format(t.staff.inviteModal.ready, { name: invite.variables.name })}
            </p>
            <p className="text-ink-2">{t.staff.inviteModal.readyHint}</p>
            <InviteLink
              link={invite.data.link}
              name={invite.variables.name}
              email={invite.variables.email}
              businessName={businessName}
            />
            <div className="flex justify-end">
              <Button type="button" onClick={close}>
                {t.staff.inviteModal.done}
              </Button>
            </div>
          </>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              void form.handleSubmit((v) => {
                invite.mutate(v);
              })(e);
            }}
            className="flex flex-col gap-3"
          >
            <p className="text-ink-2">{t.staff.inviteModal.hint}</p>
            <TextField
              label={t.staff.inviteModal.name}
              placeholder={t.staff.inviteModal.namePlaceholder}
              error={errors.name?.message}
              {...form.register('name')}
            />
            <TextField
              label={t.staff.inviteModal.email}
              type="email"
              autoComplete="off"
              error={errors.email?.message}
              {...form.register('email')}
            />
            <TextField
              label={t.staff.inviteModal.role}
              placeholder={t.staff.inviteModal.rolePlaceholder}
              error={errors.role?.message}
              {...form.register('role')}
            />
            <ApiErrorNotice error={invite.error} />
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" onClick={close}>
                {t.staff.form.cancel}
              </Button>
              <Button type="submit" disabled={invite.isPending}>
                {invite.isPending ? t.common.loading : t.staff.inviteModal.cta}
              </Button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
