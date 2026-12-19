import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { ServicesPanels } from './ServicesPanels';

export const metadata: Metadata = { title: en.services.title };

/** Service catalogue with staff assignment. The admin layout handles auth. */
export default function ServicesPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{en.services.title}</h1>
        <p className="text-ink-2 mt-1">{en.services.intro}</p>
      </div>
      <ServicesPanels />
    </>
  );
}
