import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { AppointmentsPanels } from './AppointmentsPanels';

export const metadata: Metadata = { title: en.appointments.title };

/** Every booking by status, with the detail drawer. The admin layout handles auth. */
export default function AppointmentsPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{en.appointments.title}</h1>
        <p className="text-ink-2 mt-1">{en.appointments.intro}</p>
      </div>
      <AppointmentsPanels />
    </>
  );
}
