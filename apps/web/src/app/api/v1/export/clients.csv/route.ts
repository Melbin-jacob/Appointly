import { z } from 'zod';

import { exportClientsCsv } from '@/server/queries/clients';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/export/clients.csv — owner: every client with reliability, tags and consent (data portability). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner'],
  response: z.string(),
  csv: { filename: 'clients.csv' },
  handler: async ({ db, membership }) => exportClientsCsv(db, mustMember(membership)),
});
