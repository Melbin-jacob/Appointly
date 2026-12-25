'use client';

import { useMemo } from 'react';

import { StaffPortal } from '@/components/portal/StaffPortal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { useCopy } from '@/lib/i18n/client';
import { liveSource } from '@/lib/portal/source';

export function LivePortal({ email, welcome }: { email: string | null; welcome: boolean }) {
  const t = useCopy();
  const { businessId, timezone } = useActiveBusiness();
  const source = useMemo(() => liveSource(businessId), [businessId]);
  return (
    <StaffPortal
      source={source}
      businessId={businessId}
      timeZone={timezone}
      email={email}
      initialStatus={welcome ? t.join.welcome : ''}
    />
  );
}
