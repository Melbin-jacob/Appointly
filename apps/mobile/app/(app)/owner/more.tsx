import { router } from 'expo-router';

import { AccountActions } from '@/components/AccountActions';
import { Button, Screen } from '@/components/ui';
import { useCopy } from '@/providers/locale';

/** More: the owner screens that have no tab of their own, then account actions. */
export default function Tab() {
  const t = useCopy();
  return (
    <Screen title={t.shell.nav.more}>
      <Button
        variant="ghost"
        label={t.notifications.title}
        onPress={() => {
          router.push('/notifications');
        }}
      />
      <Button
        variant="ghost"
        label={t.staff.title}
        onPress={() => {
          router.push('/team');
        }}
      />
      <Button
        variant="ghost"
        label={t.services.title}
        onPress={() => {
          router.push('/services');
        }}
      />
      <Button
        variant="ghost"
        label={t.settings.title}
        onPress={() => {
          router.push('/settings');
        }}
      />
      <Button
        variant="ghost"
        label={t.waitlist.title}
        onPress={() => {
          router.push('/waitlist');
        }}
      />
      <AccountActions />
    </Screen>
  );
}
