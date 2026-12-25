import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { WaitlistPanels } from './WaitlistPanels';

export const metadata: Metadata = { title: en.waitlist.title };

/** Owner waitlist. The admin layout handles auth (staff are sent to /staff). */
export default function WaitlistPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{en.waitlist.title}</h1>
        <p className="text-ink-2 mt-1">{en.waitlist.intro}</p>
      </div>
      <WaitlistPanels />
    </>
  );
}
