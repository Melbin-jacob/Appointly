import { registerDeviceSchema } from '@appointly/shared';
import { z } from 'zod';

import { withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/devices — register this device's Expo push token for the signed-in user (moves it if needed). */
export const POST = withApi({
  auth: 'user',
  body: registerDeviceSchema,
  response: z.null(),
  status: 204,
  handler: async ({ db, body }) => {
    const { error } = await db.rpc('register_push_token', {
      p_token: body.expoToken,
      p_platform: body.platform,
    });
    if (error) throw error;
    return null;
  },
});
