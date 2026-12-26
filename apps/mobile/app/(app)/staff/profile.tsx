import { AccountActions } from '@/components/AccountActions';
import { PortalStatus } from '@/components/portal';
import { ProfilePanel } from '@/components/portal-forms';
import { Screen } from '@/components/ui';
import { useMe } from '@/hooks/use-me';
import { useCopy } from '@/providers/locale';

export default function Profile() {
  const t = useCopy();
  const me = useMe();
  return (
    <Screen title={t.portal.tabs.profile}>
      <PortalStatus />
      <ProfilePanel email={me.data?.email ?? null} />
      <AccountActions />
    </Screen>
  );
}
