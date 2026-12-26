import { buildPreviewData, previewSource } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';

import { TabStrip } from '@/components/appointments';
import {
  AppointmentsPanel,
  PortalProvider,
  PortalStatus,
  RequestsPanel,
  ShowUpCard,
} from '@/components/portal';
import { HoursPanel, ProfilePanel, ServicesPanel } from '@/components/portal-forms';
import { Button, Notice, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { useCopy } from '@/providers/locale';

const TABS = ['requests', 'appointments', 'hours', 'services', 'profile'] as const;
type Tab = (typeof TABS)[number];

/**
 * Preview staff portal (web `/admin/staff/preview`): the owner sees the staff screens with sample data
 * (`previewSource`); nothing is saved. One screen with a section switch instead of the staff bottom tabs.
 */
export default function PreviewScreen() {
  const t = useCopy();
  const { businessId, timezone } = useActiveBusiness();
  // Built once per visit, around "now" in the business's zone.
  const [data] = useState(() => buildPreviewData(new Date(), timezone));
  const source = useMemo(() => previewSource(businessId, data), [businessId, data]);
  const [tab, setTab] = useState<Tab>('requests');
  return (
    <PortalProvider source={source} timeZone={timezone}>
      <Screen title={t.portal.preview.title}>
        <Button
          variant="ghost"
          label={t.portal.preview.back}
          onPress={() => {
            router.back();
          }}
        />
        <Notice tone="info">{format(t.portal.preview.banner, { name: data.me.displayName })}</Notice>
        <TabStrip
          tabs={TABS}
          value={tab}
          onChange={setTab}
          label={(x) => t.portal.tabs[x]}
          badge={(x) => (x === 'requests' ? String(data.pending.length) : null)}
        />
        <PortalStatus />
        <ShowUpCard />
        {tab === 'requests' ? (
          <RequestsPanel />
        ) : tab === 'appointments' ? (
          <AppointmentsPanel />
        ) : tab === 'hours' ? (
          <HoursPanel />
        ) : tab === 'services' ? (
          <ServicesPanel />
        ) : (
          <ProfilePanel email={data.me.email} />
        )}
      </Screen>
    </PortalProvider>
  );
}
