import { RoleTabs } from '@/components/RoleTabs';
import { useCopy } from '@/providers/locale';

/** Owner tabs (Phase 4): the web admin's main sections; the rest live under More. */
export default function OwnerTabs() {
  const n = useCopy().shell.nav;
  return (
    <RoleTabs
      role="owner"
      tabs={[
        { name: 'index', title: n.dashboard },
        { name: 'calendar', title: n.calendar },
        { name: 'appointments', title: n.appointments },
        { name: 'clients', title: n.clients },
        { name: 'more', title: n.more },
      ]}
    />
  );
}
