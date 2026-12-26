import { createInviteResponseSchema, createInviteSchema, invitesResponseSchema } from '@appointly/shared';

import { requestLocale } from '@/lib/i18n/server';
import { track } from '@/server/analytics';
import { createInvite, listInvites } from '@/server/queries/invites';
import { mustMember, mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/invites — owner: pending first, then accepted/revoked/expired history. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner'],
  response: invitesResponseSchema,
  handler: async ({ db, membership }) => ({
    items: await listInvites(db, mustMember(membership).businessId),
  }),
});

/** POST /api/v1/invites — owner: create + email a personal join link (also returned for copying). */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  body: createInviteSchema,
  response: createInviteResponseSchema,
  status: 201,
  handler: async ({ db, user, membership, body, req }) => {
    const { businessId } = mustMember(membership);
    const invite = await createInvite(db, businessId, mustUser(user).id, body, requestLocale(req));
    track('first_staff_invite', businessId);
    return invite;
  },
});
