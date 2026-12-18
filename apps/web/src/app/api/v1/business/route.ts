import { fromUpdateBusiness } from '@appointly/db';
import { businessResponseSchema, updateBusinessSchema } from '@appointly/shared';

import { getBusinessProfile } from '@/server/queries/business';
import { assertOwnImage } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/business — the active business profile (owner and staff). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: businessResponseSchema,
  handler: async ({ db, membership }) => ({
    business: await getBusinessProfile(db, mustMember(membership).businessId),
  }),
});

/** PATCH /api/v1/business — owner edits profile fields (column grants keep billing/SMS server-managed). */
export const PATCH = withApi({
  auth: 'member',
  roles: ['owner'],
  body: updateBusinessSchema,
  response: businessResponseSchema,
  maxBodyBytes: 16 * 1024,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    assertOwnImage(body.logoUrl, 'logos', businessId);
    const { error } = await db.from('businesses').update(fromUpdateBusiness(body)).eq('id', businessId);
    if (error) throw error;
    return { business: await getBusinessProfile(db, businessId) };
  },
});
