import 'server-only';

import { toStaff, toTimeOff } from '@appointly/db';
import { ApiError, type Membership, type Staff, type TimeOff, type UploadRequest } from '@appointly/shared';

import { serverEnv } from '../env';
import type { Db } from '../supabase';

export async function listStaff(
  db: Db,
  businessId: string,
  opts: { includeInactive: boolean; ids?: string[] },
): Promise<Staff[]> {
  let q = db
    .from('staff')
    .select('*, staff_services(service_id), staff_hours(*)')
    .eq('business_id', businessId);
  if (!opts.includeInactive) q = q.eq('is_active', true);
  if (opts.ids) q = q.in('id', opts.ids);
  const { data, error } = await q.order('display_name');
  if (error) throw error;
  return data.map(({ staff_services, staff_hours, ...row }) =>
    toStaff(row, { serviceIds: staff_services.map((s) => s.service_id), hours: staff_hours }),
  );
}

export async function getStaff(db: Db, businessId: string, staffId: string): Promise<Staff> {
  const [s] = await listStaff(db, businessId, { includeInactive: true, ids: [staffId] });
  if (!s) throw new ApiError('NOT_FOUND');
  return s;
}

/** Least privilege: staff see colleagues' names and schedules, not their personal contact details. */
export function redactForViewer(staff: Staff, viewer: Membership): Staff {
  if (viewer.role === 'owner' || viewer.staffId === staff.id) return staff;
  return { ...staff, email: null, phone: null };
}

/** The caller's own staff id (staff, or an owner who also takes bookings). */
export function myStaffId(m: Membership): string {
  if (!m.staffId) throw new ApiError('NOT_FOUND', 'You are not listed as staff in this business');
  return m.staffId;
}

export async function listTimeOff(db: Db, staffId: string): Promise<TimeOff[]> {
  const { data, error } = await db
    .from('staff_time_off')
    .select('*')
    .eq('staff_id', staffId)
    .gte('to_day', new Date().toISOString().slice(0, 10))
    .order('from_day');
  if (error) throw error;
  return data.map(toTimeOff);
}

// ── Images (Supabase Storage) ──────────────────────────────────────────────────────────────────────
export type ImageBucket = 'logos' | 'staff-photos';
const EXT: Record<UploadRequest['contentType'], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function publicPrefix(bucket: ImageBucket, folder: string): string {
  return `${serverEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${folder}/`;
}

/**
 * Signed upload into the caller's own folder. Signing runs as the caller, so the storage RLS policies
 * (owner / that staff member) decide; the bucket enforces 2 MB and image types.
 */
export async function signImageUpload(db: Db, bucket: ImageBucket, folder: string, req: UploadRequest) {
  const path = `${folder}/${crypto.randomUUID()}.${EXT[req.contentType]}`;
  const { data, error } = await db.storage.from(bucket).createSignedUploadUrl(path);
  if (error) {
    if (/row-level security|unauthori[sz]ed|403/i.test(error.message)) throw new ApiError('FORBIDDEN');
    throw error;
  }
  return {
    uploadUrl: data.signedUrl,
    token: data.token,
    publicUrl: `${publicPrefix(bucket, folder)}${path.slice(folder.length + 1)}`,
  };
}

/** Image URLs shown on the public booking page must be our own uploads in this business's folder. */
export function assertOwnImage(url: string | null | undefined, bucket: ImageBucket, folder: string): void {
  if (url === null || url === undefined) return;
  const prefix = publicPrefix(bucket, folder);
  if (!url.startsWith(prefix) || url.slice(prefix.length).includes('..')) {
    throw new ApiError('VALIDATION', 'Upload the image first, then save the link you were given', {
      details: [{ path: bucket === 'logos' ? 'logoUrl' : 'photoUrl', message: 'Not an uploaded image' }],
    });
  }
}
