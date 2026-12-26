import { ApiError, intlLocale } from '@appointly/shared';
import { errorCopy, format } from '@appointly/shared/copy';
import { ActivityIndicator } from 'react-native';

import { Body, Button, Notice, Screen } from '@/components/ui';
import { useMe } from '@/hooks/use-me';
import { useCopy } from '@/providers/locale';

/** Owner dashboard tab (its content comes with the owner screens item). */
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
    </Screen>
  );
}
