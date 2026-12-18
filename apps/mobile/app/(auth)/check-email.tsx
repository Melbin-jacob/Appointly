import { en, format } from '@appointly/shared/copy';
import { Link, useLocalSearchParams } from 'expo-router';

import { Body, Screen } from '@/components/ui';

export default function CheckEmail() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return (
    <Screen title={en.auth.checkEmailTitle}>
      <Body>{format(en.auth.checkEmailBody, { email: email ?? 'your inbox' })}</Body>
      <Link href="/sign-in">{en.auth.haveAccount}</Link>
    </Screen>
  );
}
