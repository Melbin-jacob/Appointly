import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { StaffPanels } from './StaffPanels';

export const metadata: Metadata = { title: en.staff.title };

/** Team: listed and invited staff, invites, access. The admin layout handles auth. */
export default function StaffPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{en.staff.title}</h1>
        <p className="text-ink-2 mt-1">{en.staff.intro}</p>
      </div>
      <StaffPanels />
    </>
  );
}
