'use client';

import {
  type CreateInviteInput,
  createInviteSchema,
  type CreateStaffInput,
  createStaffSchema,
  queryKeys,
} from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';

import { stepNeighbours } from '../SetupSteps';
import { StepFooter } from '../StepFooter';

const optional = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

export default function TeamStep() {
  const { businessId } = useActiveBusiness();
  const qc = useQueryClient();
  const staffKey = queryKeys.staff(businessId);
  const invitesKey = queryKeys.invites(businessId);
  const staff = useQuery({
    queryKey: staffKey,
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const invites = useQuery({
    queryKey: invitesKey,
    queryFn: ({ signal }) => api.call('invites.list', { businessId, signal }),
  });

  const listedForm = useForm<CreateStaffInput>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: { displayName: '' },
  });
  const addListed = useMutation({
    mutationFn: (body: CreateStaffInput) => api.call('staff.create', { body, businessId }),
    onSuccess: () => {
      listedForm.reset();
      return qc.invalidateQueries({ queryKey: staffKey });
    },
  });

  const inviteForm = useForm<CreateInviteInput>({
    resolver: zodResolver(createInviteSchema),
    defaultValues: { name: '', email: '' },
  });
  const invite = useMutation({
    mutationFn: (body: CreateInviteInput) => api.call('invites.create', { body, businessId }),
    onSuccess: () => {
      inviteForm.reset();
      return qc.invalidateQueries({ queryKey: invitesKey });
    },
  });

  const { prev, next } = stepNeighbours('team');
  const people = staff.data?.items ?? [];
  const pending = (invites.data?.items ?? []).filter((i) => i.status === 'pending');

  return (
    <section aria-labelledby="step-title" className="flex flex-col gap-4">
      <h2 id="step-title" className="text-2xl">
        {en.setup.team.title}
      </h2>
      <p className="text-ink-2">{en.setup.team.intro}</p>
      <ApiErrorNotice
        error={staff.error ?? invites.error ?? addListed.error ?? invite.error}
        onRetry={
          staff.error || invites.error
            ? () => void qc.invalidateQueries({ queryKey: ['business', businessId] })
            : undefined
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <form
          noValidate
          aria-labelledby="listed-title"
          onSubmit={(e) => {
            void listedForm.handleSubmit((v) => {
              addListed.mutate(v);
            })(e);
          }}
          className="rounded-card border-border bg-card flex flex-col gap-3 border p-4"
        >
          <h3 id="listed-title" className="text-lg">
            {en.setup.team.listedTitle}
          </h3>
          <p className="text-ink-3 text-sm">{en.setup.team.listedHint}</p>
          <TextField
            label={en.setup.team.name}
            autoComplete="name"
            error={listedForm.formState.errors.displayName?.message}
            {...listedForm.register('displayName')}
          />
          <TextField
            label={en.setup.team.role}
            placeholder={en.setup.team.rolePlaceholder}
            error={listedForm.formState.errors.role?.message}
            {...listedForm.register('role', { setValueAs: optional })}
          />
          <Button type="submit" disabled={addListed.isPending}>
            {addListed.isPending ? en.common.loading : en.setup.team.add}
          </Button>
        </form>

        <form
          noValidate
          aria-labelledby="invite-title"
          onSubmit={(e) => {
            void inviteForm.handleSubmit((v) => {
              invite.mutate(v);
            })(e);
          }}
          className="rounded-card border-border bg-card flex flex-col gap-3 border p-4"
        >
          <h3 id="invite-title" className="text-lg">
            {en.setup.team.inviteTitle}
          </h3>
          <p className="text-ink-3 text-sm">{en.setup.team.inviteHint}</p>
          <TextField
            label={en.setup.team.name}
            error={inviteForm.formState.errors.name?.message}
            {...inviteForm.register('name')}
          />
          <TextField
            label={en.setup.team.email}
            type="email"
            autoComplete="off"
            error={inviteForm.formState.errors.email?.message}
            {...inviteForm.register('email')}
          />
          <Button type="submit" variant="ghost" disabled={invite.isPending}>
            {invite.isPending ? en.common.loading : en.setup.team.invite}
          </Button>
          {invite.data ? (
            <Notice tone="success">
              <span className="block">
                {format(en.setup.team.inviteSent, { name: invite.variables.name })}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-2">
                <code className="bg-card text-ink rounded-control min-w-0 flex-1 px-2 py-1 text-sm [overflow-wrap:anywhere]">
                  {invite.data.link}
                </code>
                <CopyButton text={invite.data.link} />
              </span>
            </Notice>
          ) : null}
        </form>
      </div>

      <h3 className="text-lg">{en.setup.team.listLabel}</h3>
      {staff.isPending ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : people.length === 0 ? (
        <p className="text-ink-3">{en.setup.team.empty}</p>
      ) : (
        <ul aria-label={en.setup.team.listLabel} className="flex flex-col gap-2">
          {people.map((p) => (
            <li
              key={p.id}
              className="rounded-control border-border bg-card flex flex-wrap items-center justify-between gap-2 border px-3 py-2"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-semibold">{p.displayName}</span>
                {p.role ? <span className="text-ink-3 text-sm"> · {p.role}</span> : null}
              </span>
              <span className="text-ink-3 text-sm">
                {p.hasLogin ? en.setup.team.hasLogin : en.setup.team.noLogin}
              </span>
            </li>
          ))}
        </ul>
      )}
      {pending.length > 0 ? (
        <>
          <h3 className="text-lg">{en.setup.team.pendingLabel}</h3>
          <ul aria-label={en.setup.team.pendingLabel} className="flex flex-col gap-2">
            {pending.map((i) => (
              <li key={i.id} className="text-ink-2 [overflow-wrap:anywhere]">
                {format(en.setup.team.pendingRow, { name: i.name })}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {next ? <StepFooter prev={prev} next={next} /> : null}
    </section>
  );
}
