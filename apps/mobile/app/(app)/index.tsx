import { ApiError } from '@appointly/shared';
import { errorCopy } from '@appointly/shared/copy';
import { Redirect } from 'expo-router';
import { ActivityIndicator } from 'react-native';

import { Button, Notice, Screen } from '@/components/ui';
import { useMe, useMembership } from '@/hooks/use-me';
import { useCopy } from '@/providers/locale';

/** Routes a signed-in user by role: no business yet → onboarding, staff → staff tabs, owner → owner tabs. */
export default function Home() {
  const t = useCopy();
  const me = useMe();
  const membership = useMembership();

  if (me.isPending) {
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
