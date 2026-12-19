import { uploadRequestSchema, uploadResponseSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { getStaff, signImageUpload } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/staff/:id/photo-upload — owner: signed upload URL in that staff member's folder; then
 * PATCH /staff/:id { photoUrl: publicUrl }. Signed as the owner, so storage RLS applies.
 */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  params: z.object({ id: uuidSchema }),
  body: uploadRequestSchema,
  response: uploadResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => {
    const { businessId } = mustMember(membership);
    await getStaff(db, businessId, id); // 404 unless the staff member is in this business
    return signImageUpload(db, 'staff-photos', `${businessId}/${id}`, body);
  },
});
