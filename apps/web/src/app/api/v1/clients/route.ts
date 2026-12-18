import { clientsPageSchema, listClientsQuerySchema } from '@appointly/shared';

import { listClients } from '@/server/queries/clients';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/clients?q&limit&cursor — owner: all clients; staff: clients they have served. By name. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  query: listClientsQuerySchema,
  response: clientsPageSchema,
  handler: async ({ db, membership, query }) => listClients(db, mustMember(membership), query),
});
