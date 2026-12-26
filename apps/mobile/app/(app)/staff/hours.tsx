import { PortalStatus } from '@/components/portal';
import { HoursPanel } from '@/components/portal-forms';
import { Screen } from '@/components/ui';
import { useCopy } from '@/providers/locale';

export default function Hours() {
  const t = useCopy();
  return (
    <Screen title={t.portal.tabs.hours}>
      <PortalStatus />
      <HoursPanel />
    </Screen>
  );
}
