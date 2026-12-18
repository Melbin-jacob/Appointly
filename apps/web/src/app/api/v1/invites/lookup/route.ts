import { inviteLookupResponseSchema, inviteLookupSchema } from '@appointly/shared';

import { lookupInvite } from '@/server/invite-accept';
import { RATE_LIMITS } from '@/server/rate-limit';
import { withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/invites/lookup — public: what the join screen shows before sign-in. Token in the body (not the
 * URL) so it stays out of access logs. 404 INVITE_NOT_FOUND / 410 INVITE_EXPIRED.
 */
export const POST = withApi({
  auth: 'public',
  rateLimit: RATE_LIMITS.auth,
  body: inviteLookupSchema,
  response: inviteLookupResponseSchema,
  maxBodyBytes: 1024,
  handler: async ({ body }) => lookupInvite(body.token),
});
