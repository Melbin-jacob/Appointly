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
import { errorCopy, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { ActivityIndicator } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { TextInputField, WeekdayHoursFields } from '@/components/form-fields';
import { Body, Button, Field, Notice, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { localized } from '@/lib/i18n';
import { clearPendingJoin, savePendingJoin } from '@/lib/pending-join';
import { useAuth } from '@/providers/auth';
import { useCopy } from '@/providers/locale';

/**
 * Join screen (web `/join/[token]`, PRD §2.3 C), opened from `<scheme>://join/<token>` or the
 * `https://<domain>/join/<token>` universal link: check the invite → sign in or create an account → profile +
 * weekly hours → accept → staff tabs. Outside the signed-in group so it opens either way.
 */
export default function JoinScreen() {
  const t = useCopy();
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session, loading } = useAuth();
  const invite = useQuery({
    queryKey: queryKeys.inviteLookup(token),
    queryFn: () => api.call('invites.lookup', { body: { token } }),
    // An unknown / expired invite will not change on retry.
    retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
    staleTime: Infinity,
  });
  const dead = invite.error instanceof ApiError && invite.error.status < 500;
  useEffect(() => {
    if (dead) void clearPendingJoin();
  }, [dead]);

  if (invite.isPending || loading) {
    return (
      <Screen title={t.join.checking}>
        <ActivityIndicator />
      </Screen>
    );
  }
  if (invite.isError) {
    const code = invite.error instanceof ApiError ? invite.error.code : 'INTERNAL';
    return (
      <Screen title={t.errors.INVITE_NOT_FOUND}>
        {dead ? (
          <Body>{code === 'INVITE_EXPIRED' ? t.errors.INVITE_EXPIRED : t.join.notFoundHint}</Body>
        ) : (
          <ErrorNotice error={invite.error} retry={() => void invite.refetch()} />
        )}
        <Button
          variant="ghost"
          label={t.join.goToPortal}
          onPress={() => {
            void clearPendingJoin().then(() => {
              router.replace('/');
            });
          }}
        />
      </Screen>
    );
  }
  const inv = invite.data;
  return (
    <Screen title={format(t.join.title, { business: inv.businessName })}>
      <Body>{t.join.intro}</Body>
      {session ? (
        <JoinForm token={token} invite={inv} accountEmail={session.user.email ?? ''} />
      ) : (
        <SignInFirst token={token} invite={inv} />
      )}
    </Screen>
  );
}

function SignInFirst({ token, invite }: { token: string; invite: InviteLookupResponse }) {
  const t = useCopy();
  const go = (href: '/sign-up' | '/sign-in') => {
    void savePendingJoin(token).then(() => {
      router.push(href);
    });
  };
  return (
    <>
      <Body>{format(t.join.greeting, { name: invite.name, business: invite.businessName })}</Body>
      <Notice tone="info">{`${t.join.signInRequired} ${t.join.signInHint}`}</Notice>
      <Button
        label={t.join.createAccount}
        onPress={() => {
          go('/sign-up');
        }}
      />
      <Button
        variant="ghost"
        label={t.join.signIn}
        onPress={() => {
          go('/sign-in');
        }}
      />
    </>
  );
}

function JoinForm({
  token,
  invite,
  accountEmail,
}: {
  token: string;
  invite: InviteLookupResponse;
  accountEmail: string;
}) {
  const t = useCopy();
  const qc = useQueryClient();
  const form = useForm<JoinFormValues, unknown, JoinFormOutput>({
    resolver: localized(zodResolver(joinFormSchema), t),
    defaultValues: { displayName: invite.name, role: invite.role ?? '', weekdays: DEFAULT_JOIN_WEEKDAYS },
  });
  const e = form.formState.errors;
  const accept = useMutation({
    mutationFn: (v: JoinFormOutput) => api.call('invites.accept', { body: toAcceptInvite(token, v) }),
    onSuccess: async () => {
      await clearPendingJoin();
      // The caller now belongs to a business: drop anything cached while they did not.
      await qc.invalidateQueries();
      router.replace('/');
    },
  });
  const conflict = accept.error instanceof ApiError && accept.error.code === 'CONFLICT';
  return (
    <FormProvider {...form}>
      <Body>{t.join.profileTitle}</Body>
      <TextInputField
        control={form.control}
        name="displayName"
        label={t.join.name}
        error={e.displayName?.message}
      />
      <TextInputField
        control={form.control}
        name="role"
        label={t.join.role}
        hint={t.join.roleHint}
        error={e.role?.message}
      />
      <Field label={t.join.email} hint={t.join.emailHint} value={accountEmail} editable={false} />
      <Body>{t.join.hoursTitle}</Body>
      <Body>{t.join.hoursIntro}</Body>
      <WeekdayHoursFields />
      {conflict ? (
        <>
          <Notice tone="info">{t.join.alreadyMember}</Notice>
          <Button
            variant="ghost"
            label={t.join.goToPortal}
            onPress={() => {
              void clearPendingJoin().then(() => {
                router.replace('/');
              });
            }}
          />
        </>
      ) : accept.error ? (
        <Notice tone="error">
          {errorCopy(accept.error instanceof ApiError ? accept.error.code : 'INTERNAL', t)}
        </Notice>
      ) : null}
      <Button
        label={t.join.cta}
        busy={accept.isPending || accept.isSuccess}
        onPress={() =>
          void form.handleSubmit((v) => {
            accept.mutate(v);
          })()
        }
      />
    </FormProvider>
  );
}
