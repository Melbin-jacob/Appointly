import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { AppointmentsPanels } from './AppointmentsPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.appointments.title };
}

/** Every booking by status, with the detail drawer. The admin layout handles auth. */
export default async function AppointmentsPage() {
  const t = await getServerCopy();
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{t.appointments.title}</h1>
        <p className="text-ink-2 mt-1">{t.appointments.intro}</p>
      </div>
      <AppointmentsPanels />
    </>
  );
}
