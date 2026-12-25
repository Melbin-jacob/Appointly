'use client';

import { en } from '@appointly/shared/copy';
import { useMemo } from 'react';

import { StaffPortal } from '@/components/portal/StaffPortal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { liveSource } from '@/lib/portal/source';

export function LivePortal({ email, welcome }: { email: string | null; welcome: boolean }) {
  const { businessId, timezone } = useActiveBusiness();
  const source = useMemo(() => liveSource(businessId), [businessId]);
  return (
    <StaffPortal
      source={source}
      businessId={businessId}
      timeZone={timezone}
      email={email}
      initialStatus={welcome ? en.join.welcome : ''}
    />
  );
}
