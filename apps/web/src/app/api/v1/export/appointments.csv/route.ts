import { z } from 'zod';

import { exportAppointmentsCsv } from '@/server/queries/clients';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/export/appointments.csv — owner: full booking history with staff, service and client. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner'],
  response: z.string(),
  csv: { filename: 'appointments.csv' },
  handler: async ({ db, membership }) => exportAppointmentsCsv(db, mustMember(membership)),
});
