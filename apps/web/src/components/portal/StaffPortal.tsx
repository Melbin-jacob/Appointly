'use client';

import { format } from '@appointly/shared/copy';
import { useMemo, useState } from 'react';

import { StaffAvatar } from '@/components/admin/StaffAvatar';
import { useCopy } from '@/lib/i18n/client';
import type { PortalSource } from '@/lib/portal/source';
import { useRovingTabs } from '@/lib/use-roving-tabs';

import { AppointmentsTab } from './AppointmentsTab';
import { HoursTab } from './HoursTab';
import { PortalProvider, usePortalQuery } from './PortalContext';
import { ProfileTab } from './ProfileTab';
import { RequestsTab } from './RequestsTab';
import { ServicesTab } from './ServicesTab';
import { ShowUpCard } from './ShowUpCard';

const TABS = ['requests', 'appointments', 'hours', 'services', 'profile'] as const;
type Tab = (typeof TABS)[number];

/**
 * The staff portal (PRD §2.2): Requests (default), Appointments, Hours & time off, Services, Profile, plus the
 * show-up card. Renders the same for a signed-in staff member (`liveSource`) and for the owner's preview
 * (`previewSource`, sample data, writes nothing).
 */
export function StaffPortal({
  source,
  businessId,
  timeZone,
  email,
  initialStatus = '',
}: {
  source: PortalSource;
  businessId: string;
  timeZone: string;
  email: string | null;
  /** First status line, e.g. "Welcome aboard ✓" straight after joining. */
  initialStatus?: string;
}) {
  const [status, setStatus] = useState(initialStatus);
  const value = useMemo(
    () => ({ source, businessId, timeZone, say: setStatus }),
    [source, businessId, timeZone],
  );
  return (
    <PortalProvider value={value}>
      <PortalBody status={status} email={email} />
    </PortalProvider>
  );
}

function PortalBody({ status, email }: { status: string; email: string | null }) {
  const t = useCopy();
  const [tab, setTab] = useState<Tab>('requests');
  const tabs = useRovingTabs(TABS, tab, setTab);
  const me = usePortalQuery('me', (s) => s.me);
  const pending = usePortalQuery('pending', (s) => s.pending);
  const pendingCount = pending.data?.length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        {me.data ? (
          <StaffAvatar name={me.data.displayName} color={me.data.color} photoUrl={me.data.photoUrl} />
        ) : null}
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h1 className="text-3xl">
            {me.data ? format(t.portal.greeting, { name: me.data.displayName }) : t.portal.title}
          </h1>
          {me.data?.role ? <p className="text-ink-3">{me.data.role}</p> : null}
        </div>
      </div>
      <p role="status" className="text-success font-semibold empty:hidden">
        {status}
      </p>

      <div className="rounded-card border-border bg-card border">
        <h2 id="portal-tabs" className="sr-only">
          {t.portal.tabsLabel}
        </h2>
        <div className="border-border overflow-x-auto border-b px-2 pt-2 sm:px-4">
          <div role="tablist" aria-labelledby="portal-tabs" className="flex gap-1" onKeyDown={tabs.onKeyDown}>
            {TABS.map((tabId) => (
              <button
                key={tabId}
                ref={tabs.ref(tabId)}
                id={`portal-tab-${tabId}`}
                role="tab"
                type="button"
                aria-selected={tab === tabId}
                aria-controls="portal-panel"
                tabIndex={tab === tabId ? 0 : -1}
                onClick={() => {
                  setTab(tabId);
                }}
                className={`-mb-px flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 font-semibold whitespace-nowrap ${
                  tab === tabId ? 'border-gold text-ink' : 'text-ink-3 hover:text-ink border-transparent'
                }`}
              >
                {t.portal.tabs[tabId]}
                {tabId === 'requests' && pendingCount > 0 ? (
                  <span aria-hidden="true" className="bg-amber text-on-gold rounded-full px-1.5 text-xs">
                    {pendingCount}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
        <div
          id="portal-panel"
          role="tabpanel"
          aria-labelledby={`portal-tab-${tab}`}
          tabIndex={0}
          className="p-4"
        >
          {tab === 'requests' ? (
            <RequestsTab />
          ) : tab === 'appointments' ? (
            <AppointmentsTab />
          ) : tab === 'hours' ? (
            <HoursTab />
          ) : tab === 'services' ? (
            <ServicesTab />
          ) : (
            <ProfileTab email={email} />
          )}
        </div>
      </div>
      <ShowUpCard />
    </div>
  );
}
