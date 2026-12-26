import { acceptInviteSchema, ApiError, staffResponseSchema } from '@appointly/shared';

import { track } from '@/server/analytics';
import { acceptInvite } from '@/server/invite-accept';
import { getStaff } from '@/server/queries/staff';
import { RATE_LIMITS } from '@/server/rate-limit';
import { mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/invites/accept — signed-in user joins the business as staff. The staff email is the account's
 * (verified) email, never a body field. Afterwards the caller reads their own row through RLS.
 */
export const POST = withApi({
  auth: 'user',
  rateLimit: RATE_LIMITS.auth,
  body: acceptInviteSchema,
  response: staffResponseSchema,
  status: 201,
  handler: async ({ db, user, body }) => {
    const u = mustUser(user);
    if (!u.email) throw new ApiError('FORBIDDEN', 'Your account has no email address');
    const { staffId, businessId } = await acceptInvite({ id: u.id, email: u.email }, body);
    track('invite_accepted', businessId);
    return { staff: await getStaff(db, businessId, staffId) };
  },
});
