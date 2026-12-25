import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { ClientsPanels } from './ClientsPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.clients.title };
}

/** Client list with search. The admin layout handles auth. */
export default async function ClientsPage() {
  const t = await getServerCopy();
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{t.clients.title}</h1>
        <p className="text-ink-2 mt-1">{t.clients.intro}</p>
      </div>
      <ClientsPanels />
    </>
  );
}
