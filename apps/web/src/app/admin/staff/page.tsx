import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { StaffPanels } from './StaffPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.staff.title };
}

/** Team: listed and invited staff, invites, access. The admin layout handles auth. */
export default async function StaffPage() {
  const t = await getServerCopy();
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{t.staff.title}</h1>
        <p className="text-ink-2 mt-1">{t.staff.intro}</p>
      </div>
      <StaffPanels />
    </>
  );
}
