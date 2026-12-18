import { notificationsPageSchema, notificationsQuerySchema } from '@appointly/shared';

import { listNotifications } from '@/server/queries/notifications';
import { mustMember, mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/notifications?unreadOnly&limit&cursor — the caller's in-app notifications, newest first. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  query: notificationsQuerySchema,
  response: notificationsPageSchema,
  handler: async ({ db, user, membership, query }) =>
    listNotifications(db, mustUser(user).id, mustMember(membership).businessId, query),
});
