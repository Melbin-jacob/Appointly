import { format } from '@appointly/shared/copy';
import { Link, useLocalSearchParams } from 'expo-router';

import { Body, Screen } from '@/components/ui';
import { useCopy } from '@/providers/locale';

export default function CheckEmail() {
  const t = useCopy();
  const { email } = useLocalSearchParams<{ email?: string }>();
  return (
    <Screen title={t.auth.checkEmailTitle}>
      <Body>{format(t.auth.checkEmailBody, { email: email ?? t.auth.yourInbox })}</Body>
      <Link href="/sign-in">{t.auth.haveAccount}</Link>
    </Screen>
  );
}
