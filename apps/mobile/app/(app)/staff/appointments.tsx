import { AppointmentsPanel, PortalStatus, ShowUpCard } from '@/components/portal';
import { Screen } from '@/components/ui';
import { useCopy } from '@/providers/locale';

/** My appointments, with the show-up question when one is due. */
export default function Appointments() {
  const t = useCopy();
  return (
    <Screen title={t.portal.tabs.appointments}>
      <PortalStatus />
      <ShowUpCard />
      <AppointmentsPanel />
    </Screen>
  );
}
