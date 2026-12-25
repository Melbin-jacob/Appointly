import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { CalendarPanels } from './CalendarPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.calendar.title };
}

/** Week calendar by team member, with the mini month. The admin layout handles auth. */
export default async function CalendarPage() {
  const t = await getServerCopy();
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{t.calendar.title}</h1>
        <p className="text-ink-2 mt-1">{t.calendar.intro}</p>
      </div>
      <CalendarPanels />
    </>
  );
}
