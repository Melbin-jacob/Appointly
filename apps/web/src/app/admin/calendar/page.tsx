import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { CalendarPanels } from './CalendarPanels';

export const metadata: Metadata = { title: en.calendar.title };

/** Week calendar by team member, with the mini month. The admin layout handles auth. */
export default function CalendarPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{en.calendar.title}</h1>
        <p className="text-ink-2 mt-1">{en.calendar.intro}</p>
      </div>
      <CalendarPanels />
    </>
  );
}
