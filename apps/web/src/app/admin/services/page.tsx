import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { ServicesPanels } from './ServicesPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.services.title };
}

/** Service catalogue with staff assignment. The admin layout handles auth. */
export default async function ServicesPage() {
  const t = await getServerCopy();
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{t.services.title}</h1>
        <p className="text-ink-2 mt-1">{t.services.intro}</p>
      </div>
      <ServicesPanels />
    </>
  );
}
