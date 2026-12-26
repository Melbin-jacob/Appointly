import { ApiError } from '@appointly/shared';
import { errorCopy } from '@appointly/shared/copy';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, Notice, Screen } from '@/components/ui';
import { useMe, useMembership } from '@/hooks/use-me';
import { readPendingJoin } from '@/lib/pending-join';
import { useCopy } from '@/providers/locale';

/**
 * Routes a signed-in user: an invite opened before sign-in → join screen; else by role: no business yet →
 * onboarding, staff → staff tabs, owner → owner tabs.
 */
export default function Home() {
  const t = useCopy();
  const me = useMe();
  const membership = useMembership();
  // undefined = still reading the device; null = none.
  const [pendingJoin, setPendingJoin] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void readPendingJoin().then(setPendingJoin);
  }, []);

  if (pendingJoin) return <Redirect href={{ pathname: '/join/[token]', params: { token: pendingJoin } }} />;
  if (me.isPending || pendingJoin === undefined) {
    return (
      <Screen title={t.common.loading}>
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
  if (!membership) return <Redirect href="/onboarding" />;
  return <Redirect href={membership.role === 'staff' ? '/staff' : '/owner'} />;
}
