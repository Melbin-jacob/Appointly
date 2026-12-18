import { ApiError } from '@appointly/shared';
import { en, errorCopy, format } from '@appointly/shared/copy';
import { Redirect } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { Body, Button, Notice, Screen } from '@/components/ui';
import { useMe } from '@/hooks/use-me';
import { supabase } from '@/lib/supabase';

/** Phase 1: empty dashboard. Role-based tabs arrive in Phase 4. */
export default function Dashboard() {
  const me = useMe();

  if (me.isPending) {
    return (
      <Screen title={en.dashboard.title}>
        <ActivityIndicator />
      </Screen>
    );
  }
  if (me.isError) {
    const code = me.error instanceof ApiError ? me.error.code : 'INTERNAL';
    return (
      <Screen title={en.dashboard.title}>
        <Notice tone="error">{errorCopy(code)}</Notice>
        <Button label={en.common.retry} onPress={() => void me.refetch()} />
      </Screen>
    );
  }

  const biz = me.data.activeBusiness;
  if (!biz && me.data.memberships.length === 0) return <Redirect href="/onboarding" />;

  return (
    <Screen title={en.dashboard.title}>
      {biz ? (
        <>
          <Body>{biz.name}</Body>
          <Notice tone="info">{en.dashboard.emptyBody}</Notice>
          {biz.subscriptionStatus === 'trialing' && biz.trialEndsAt ? (
            <Body>
              {format(en.dashboard.trialEnds, {
                date: new Intl.DateTimeFormat('en-CA', {
                  dateStyle: 'medium',
                  timeZone: biz.timezone,
                }).format(new Date(biz.trialEndsAt)),
              })}
            </Body>
          ) : null}
        </>
      ) : (
        <Body>{en.dashboard.noBusiness}</Body>
      )}
      <Button variant="ghost" label={en.auth.signOut} onPress={() => void supabase.auth.signOut()} />
    </Screen>
  );
}
