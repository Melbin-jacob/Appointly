import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { AdminShell } from '@/components/shell/AdminShell';
import { getSessionContext } from '@/server/session';

/** Every /admin page: signed in, with a business (else onboarding), inside the shell. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getSessionContext();
  if (!session) redirect('/login?next=/admin');
  const { active, business } = session;
  if (!active || !business) redirect('/onboarding');
  return (
    <AdminShell
      email={session.email}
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
    </AdminShell>
  );
}
