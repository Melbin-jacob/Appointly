import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { StaffShell } from '@/components/shell/StaffShell';
import { getSessionContext } from '@/server/session';

/** /staff: signed-in staff members only. Owners use /admin (and its "👁 Preview staff portal"). */
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const session = await getSessionContext();
  if (!session) redirect('/login?next=/staff');
  const { active, business } = session;
  if (!active || !business) redirect('/onboarding');
  if (active.role !== 'staff') redirect('/admin');
  return (
    <StaffShell
      business={{
        businessId: business.id,
        name: business.name,
        slug: business.slug,
        role: active.role,
        staffId: active.staffId,
        timezone: business.timezone,
      }}
    >
      {children}
    </StaffShell>
  );
}
