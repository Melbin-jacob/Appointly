import { RoleTabs } from '@/components/RoleTabs';
import { useCopy } from '@/providers/locale';

/** Staff tabs (Phase 4): the same sections as the web staff portal. */
export default function StaffTabs() {
  const p = useCopy().portal.tabs;
  return (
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
  );
}
