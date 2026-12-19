'use client';

import { en, format } from '@appointly/shared/copy';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { StaffPortal } from '@/components/portal/StaffPortal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Notice } from '@/components/ui/notice';
import { buildPreviewData, previewSource } from '@/lib/portal/preview';

export function PreviewPortal() {
  const { businessId, role, timezone } = useActiveBusiness();
  // Built once per visit, around "now" in the business's zone.
  const [data] = useState(() => buildPreviewData(new Date(), timezone));
  const source = useMemo(() => previewSource(businessId, data), [businessId, data]);
  if (role !== 'owner') return <Notice tone="info">{en.settings.ownerOnly}</Notice>;

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/staff" className="text-ink-2 self-start underline underline-offset-4">
        {en.portal.preview.back}
      </Link>
      <div
        role="note"
        className="rounded-card border-amber bg-amber-bg text-ink border-2 border-dashed p-3 font-semibold"
      >
        {format(en.portal.preview.banner, { name: data.me.displayName })}
      </div>
      <StaffPortal source={source} businessId={businessId} timeZone={timezone} email={data.me.email} />
    </div>
  );
}
