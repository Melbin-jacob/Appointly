'use client';

import {
  ApiError,
  DEFAULT_JOIN_WEEKDAYS,
  type InviteLookupResponse,
  type JoinFormOutput,
  joinFormSchema,
  type JoinFormValues,
  queryKeys,
  toAcceptInvite,
} from '@appointly/shared';
import { en, errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { WeekdayHoursFields } from '@/components/portal/WeekdayHoursFields';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';

const cardClass = 'rounded-card bg-card shadow-card border-border flex flex-col gap-4 border p-6';

/**
 * Join screen (PRD §2.3 C, §5.4): check the invite → sign in or create an account (back here afterwards) →
 * profile + weekly hours → accept → staff portal with "Welcome aboard ✓".
 */
export function JoinFlow({
  token,
  signedIn,
  accountEmail,
}: {
  token: string;
  signedIn: boolean;
  accountEmail: string | null;
}) {
  const invite = useQuery({
    queryKey: queryKeys.inviteLookup(token),
    queryFn: () => api.call('invites.lookup', { body: { token } }),
    // An unknown / expired invite will not change on retry.
    retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
    staleTime: Infinity,
  });

  if (invite.isPending) {
    return (
      <section className={cardClass} aria-busy="true">
        <h1 className="text-2xl">{en.join.checking}</h1>
      </section>
    );
  }
  if (invite.isError) {
    const code = invite.error instanceof ApiError ? invite.error.code : 'INTERNAL';
    const known = code === 'INVITE_NOT_FOUND' || code === 'INVITE_EXPIRED' || code === 'VALIDATION';
    return (
      <section className={cardClass}>
        <h1 className="text-2xl">{en.errors.INVITE_NOT_FOUND}</h1>
        {known ? (
          <p className="text-ink-2">
            {code === 'INVITE_EXPIRED' ? en.errors.INVITE_EXPIRED : en.join.notFoundHint}
          </p>
        ) : (
          <ApiErrorNotice error={invite.error} onRetry={() => void invite.refetch()} />
        )}
      </section>
    );
  }

  const inv = invite.data;
  const intro = (
    <div className="flex flex-col gap-1">
      <h1 className="text-3xl [overflow-wrap:anywhere]">
        {format(en.join.title, { business: inv.businessName })}
      </h1>
      <p className="text-ink-2">{en.join.intro}</p>
    </div>
  );
  if (!signedIn) return <SignInFirst token={token} invite={inv} intro={intro} />;
  return <JoinForm token={token} invite={inv} accountEmail={accountEmail} intro={intro} />;
}

function SignInFirst({
  token,
  invite,
  intro,
}: {
  token: string;
  invite: InviteLookupResponse;
  intro: ReactNode;
}) {
  const next = encodeURIComponent(`/join/${token}`);
  const email = encodeURIComponent(invite.email);
  return (
    <section className={cardClass}>
      {intro}
      <p className="[overflow-wrap:anywhere]">
        {format(en.join.greeting, { name: invite.name, business: invite.businessName })}
      </p>
      <Notice tone="info">
        <strong className="block">{en.join.signInRequired}</strong>
        {en.join.signInHint}
      </Notice>
      <div className="flex flex-wrap gap-3">
        <Link
          href={`/signup?next=${next}&email=${email}`}
          className="rounded-control bg-gold text-on-gold inline-flex min-h-11 items-center px-4 font-semibold"
        >
          {en.join.createAccount}
        </Link>
        <Link
          href={`/login?next=${next}`}
          className="rounded-control border-border inline-flex min-h-11 items-center border px-4 font-semibold"
        >
          {en.join.signIn}
        </Link>
      </div>
    </section>
  );
}

function JoinForm({
  token,
  invite,
  accountEmail,
  intro,
}: {
  token: string;
  invite: InviteLookupResponse;
  accountEmail: string | null;
  intro: ReactNode;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const form = useForm<JoinFormValues, unknown, JoinFormOutput>({
    resolver: zodResolver(joinFormSchema),
    defaultValues: { displayName: invite.name, role: invite.role ?? '', weekdays: DEFAULT_JOIN_WEEKDAYS },
  });
  const errors = form.formState.errors;

  const accept = useMutation({
    mutationFn: (v: JoinFormOutput) => api.call('invites.accept', { body: toAcceptInvite(token, v) }),
    onSuccess: async () => {
      // The caller now belongs to a business: drop anything cached while they did not.
      await qc.invalidateQueries();
      router.replace('/staff?welcome=1');
      router.refresh();
    },
  });
  const conflict = accept.error instanceof ApiError && accept.error.code === 'CONFLICT';

  return (
    <FormProvider {...form}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          void form.handleSubmit((v) => {
            accept.mutate(v);
          })(e);
        }}
      >
        <section className={cardClass} aria-labelledby="join-profile">
          {intro}
          <h2 id="join-profile" className="text-xl">
            {en.join.profileTitle}
          </h2>
          <TextField
            label={en.join.name}
            autoComplete="name"
            error={errors.displayName?.message}
            {...form.register('displayName')}
          />
          <TextField
            label={en.join.role}
            hint={en.join.roleHint}
            error={errors.role?.message}
            {...form.register('role')}
          />
          <TextField label={en.join.email} hint={en.join.emailHint} value={accountEmail ?? ''} readOnly />
          <p className="text-ink-3 text-sm">{en.join.photoHint}</p>
        </section>

        <section className={cardClass} aria-labelledby="join-hours">
          <div>
            <h2 id="join-hours" className="text-xl">
              {en.join.hoursTitle}
            </h2>
            <p className="text-ink-2">{en.join.hoursIntro}</p>
          </div>
          <WeekdayHoursFields />
        </section>

        {conflict ? (
          <Notice tone="info">
            {en.join.alreadyMember}{' '}
            <Link href="/staff" className="underline">
              {en.join.goToPortal}
            </Link>
          </Notice>
        ) : accept.error ? (
          <Notice tone="error">
            {errorCopy(accept.error instanceof ApiError ? accept.error.code : 'INTERNAL')}
          </Notice>
        ) : null}
        <div>
          <Button type="submit" disabled={accept.isPending || accept.isSuccess}>
            {accept.isPending || accept.isSuccess ? en.common.loading : en.join.cta}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
