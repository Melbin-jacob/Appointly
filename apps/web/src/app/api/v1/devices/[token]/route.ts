import { expoPushTokenSchema } from '@appointly/shared';
import { z } from 'zod';

import { mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** DELETE /api/v1/devices/:token — stop pushes to this device (sign-out). Idempotent. */
export const DELETE = withApi({
  auth: 'user',
  params: z.object({ token: expoPushTokenSchema }),
  response: z.null(),
  status: 204,
  handler: async ({ db, user, params }) => {
    const { error } = await db
      .from('push_tokens')
      .delete()
      .eq('expo_token', params.token)
      .eq('user_id', mustUser(user).id);
    if (error) throw error;
    return null;
  },
});
