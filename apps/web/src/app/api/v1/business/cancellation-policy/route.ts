import { fromCancellationPolicy } from '@appointly/db';
import { cancellationPolicyResponseSchema, cancellationPolicySchema } from '@appointly/shared';

import { getCancellationPolicy } from '@/server/queries/business';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/business/cancellation-policy — owner and staff (same text customers see). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: cancellationPolicyResponseSchema,
  handler: async ({ db, membership }) => ({
    policy: await getCancellationPolicy(db, mustMember(membership).businessId),
  }),
});

/** PUT /api/v1/business/cancellation-policy — replace the policy. `hoursNotice` decides late cancels. */
export const PUT = withApi({
  auth: 'member',
  roles: ['owner'],
  body: cancellationPolicySchema,
  response: cancellationPolicyResponseSchema,
  maxBodyBytes: 16 * 1024,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    const { error } = await db
      .from('cancellation_policies')
      .upsert(
        { ...fromCancellationPolicy(businessId, body), business_id: businessId },
        { onConflict: 'business_id' },
      );
    if (error) throw error;
    return { policy: await getCancellationPolicy(db, businessId) };
  },
});
