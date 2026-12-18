import { uploadRequestSchema, uploadResponseSchema } from '@appointly/shared';

import { signImageUpload } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/business/logo-upload — signed upload URL; then PATCH /business { logoUrl: publicUrl }. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  body: uploadRequestSchema,
  response: uploadResponseSchema,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    return signImageUpload(db, 'logos', businessId, body);
  },
});
