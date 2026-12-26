import { PortalStatus, RequestsPanel, ShowUpCard } from '@/components/portal';
import { Screen } from '@/components/ui';
import { useCopy } from '@/providers/locale';

/** Requests (default staff tab): the show-up question first, then requests and booking updates. */
export default function Requests() {
  const t = useCopy();
  return (
    <Screen title={t.portal.tabs.requests}>
      <PortalStatus />
      <ShowUpCard />
      <RequestsPanel />
    </Screen>
  );
}
