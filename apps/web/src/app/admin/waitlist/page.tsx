import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { WaitlistPanels } from './WaitlistPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.waitlist.title };
}

/** Owner waitlist. The admin layout handles auth (staff are sent to /staff). */
export default async function WaitlistPage() {
  const t = await getServerCopy();
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{t.waitlist.title}</h1>
        <p className="text-ink-2 mt-1">{t.waitlist.intro}</p>
      </div>
      <WaitlistPanels />
    </>
  );
}
