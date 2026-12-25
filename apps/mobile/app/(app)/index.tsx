import { ApiError, intlLocale } from '@appointly/shared';
import { errorCopy, format } from '@appointly/shared/copy';
import { Redirect } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { LanguagePicker } from '@/components/LanguagePicker';
import { Body, Button, Notice, Screen } from '@/components/ui';
import { useMe } from '@/hooks/use-me';
import { supabase } from '@/lib/supabase';
import { useCopy } from '@/providers/locale';

/** Phase 1: empty dashboard. Role-based tabs arrive in Phase 4. */
export default function Dashboard() {
  const t = useCopy();
  const me = useMe();

  if (me.isPending) {
    return (
      <Screen title={t.dashboard.title}>
        <ActivityIndicator />
      </Screen>
    );
  }
  if (me.isError) {
    const code = me.error instanceof ApiError ? me.error.code : 'INTERNAL';
    return (
      <Screen title={t.dashboard.title}>
        <Notice tone="error">{errorCopy(code, t)}</Notice>
        <Button label={t.common.retry} onPress={() => void me.refetch()} />
      </Screen>
    );
  }

  const biz = me.data.activeBusiness;
  if (!biz && me.data.memberships.length === 0) return <Redirect href="/onboarding" />;

  return (
    <Screen title={t.dashboard.title}>
      {biz ? (
        <>
          <Body>{biz.name}</Body>
          <Notice tone="info">{t.dashboard.emptyBody}</Notice>
          {biz.subscriptionStatus === 'trialing' && biz.trialEndsAt ? (
            <Body>
              {format(t.dashboard.trialEnds, {
                date: new Intl.DateTimeFormat(intlLocale(t.locale), {
                  dateStyle: 'medium',
                  timeZone: biz.timezone,
                }).format(new Date(biz.trialEndsAt)),
              })}
            </Body>
          ) : null}
        </>
      ) : (
        <Body>{t.dashboard.noBusiness}</Body>
      )}
      <LanguagePicker />
      <Button variant="ghost" label={t.auth.signOut} onPress={() => void supabase.auth.signOut()} />
    </Screen>
  );
}
