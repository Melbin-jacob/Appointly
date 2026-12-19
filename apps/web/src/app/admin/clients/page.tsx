import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { ClientsPanels } from './ClientsPanels';

export const metadata: Metadata = { title: en.clients.title };

/** Client list with search. The admin layout handles auth. */
export default function ClientsPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{en.clients.title}</h1>
        <p className="text-ink-2 mt-1">{en.clients.intro}</p>
      </div>
      <ClientsPanels />
    </>
  );
}
