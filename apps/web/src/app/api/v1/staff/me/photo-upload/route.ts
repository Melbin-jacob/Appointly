import { uploadRequestSchema, uploadResponseSchema } from '@appointly/shared';

import { myStaffId, signImageUpload } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/staff/me/photo-upload — signed upload URL; then PATCH /staff/me { photoUrl: publicUrl }. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  body: uploadRequestSchema,
  response: uploadResponseSchema,
  handler: async ({ db, membership, body }) => {
    const m = mustMember(membership);
    return signImageUpload(db, 'staff-photos', `${m.businessId}/${myStaffId(m)}`, body);
  },
});
