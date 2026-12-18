import { toBusiness } from '@appointly/db';
import { type MeResponse, meResponseSchema } from '@appointly/shared';

import { emailConfirmed, isPlatformAdmin, listMemberships, pickMembership } from '@/server/auth';
import { mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/me — who am I, which businesses do I belong to, and the active one (D-01). */
export const GET = withApi({
  auth: 'user',
  response: meResponseSchema,
  handler: async ({ req, db, user }): Promise<MeResponse> => {
    const me = mustUser(user);
    const [memberships, confirmed] = await Promise.all([listMemberships(db), emailConfirmed(db, req)]);
    const active = pickMembership(memberships, req.headers.get('x-business-id')) ?? memberships[0] ?? null;

    let activeBusiness = null;
    if (active) {
      const { data, error } = await db.from('businesses').select('*').eq('id', active.businessId).single();
      if (error) throw error;
      activeBusiness = toBusiness(data);
    }

    return {
      userId: me.id,
      email: me.email,
      emailConfirmed: confirmed,
      isPlatformAdmin: isPlatformAdmin(me, confirmed),
      memberships,
      activeBusiness,
    };
  },
});
