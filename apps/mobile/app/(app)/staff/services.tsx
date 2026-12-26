import { PortalStatus } from '@/components/portal';
import { ServicesPanel } from '@/components/portal-forms';
import { Screen } from '@/components/ui';
import { useCopy } from '@/providers/locale';

export default function Services() {
  const t = useCopy();
  return (
    <Screen title={t.portal.tabs.services}>
      <PortalStatus />
      <ServicesPanel />
    </Screen>
  );
}
