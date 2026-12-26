'use client';

import { liveSource } from '@appointly/shared';
import { useMemo } from 'react';

import { StaffPortal } from '@/components/portal/StaffPortal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { uploadSigned } from '@/lib/photo-upload';

export function LivePortal({ email, welcome }: { email: string | null; welcome: boolean }) {
  const t = useCopy();
  const { businessId, timezone } = useActiveBusiness();
  const source = useMemo(() => liveSource(api, businessId, uploadSigned), [businessId]);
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
