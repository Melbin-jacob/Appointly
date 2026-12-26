import { liveSource } from '@appointly/shared';
import { useMemo } from 'react';

import { PortalProvider } from '@/components/portal';
import { RoleTabs } from '@/components/RoleTabs';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';

/** Staff tabs (Phase 4): the web staff portal's sections, all reading the signed-in member's live data. */
export default function StaffTabs() {
  const p = useCopy().portal.tabs;
  const { businessId, timezone } = useActiveBusiness();
  // No photo uploader on mobile yet: the Profile screen offers no photo change.
  const source = useMemo(() => liveSource(api, businessId), [businessId]);
  return (
    <PortalProvider source={source} timeZone={timezone}>
      <RoleTabs
        role="staff"
        tabs={[
          { name: 'index', title: p.requests },
          { name: 'appointments', title: p.appointments },
          { name: 'hours', title: p.hours },
          { name: 'services', title: p.services },
          { name: 'profile', title: p.profile },
        ]}
      />
    </PortalProvider>
  );
}
