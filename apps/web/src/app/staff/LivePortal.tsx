'use client';

import { useMemo } from 'react';

import { StaffPortal } from '@/components/portal/StaffPortal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { liveSource } from '@/lib/portal/source';

export function LivePortal({ email }: { email: string | null }) {
  const { businessId, timezone } = useActiveBusiness();
  const source = useMemo(() => liveSource(businessId), [businessId]);
  return <StaffPortal source={source} businessId={businessId} timeZone={timezone} email={email} />;
}
