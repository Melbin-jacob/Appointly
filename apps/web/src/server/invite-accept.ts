import 'server-only';

import { fromStaffDayHours } from '@appointly/db';
import { type AcceptInviteInput, ApiError, type InviteLookupResponse } from '@appointly/shared';

import { hashInviteToken } from './invite-token';
import { assertOwnImage } from './queries/staff';
import { createAdminClient } from './supabase';

/**
 * Invite lookup and acceptance run before the joiner is a member of the business, so RLS cannot authorise
 * them: they use the secret-key client (CLAUDE.md allows it for invite acceptance) and are keyed only by the
 * token hash. Everything else about the caller comes from their verified access token.
 */
async function findInvite(token: string, opts: { allowAccepted?: boolean } = {}) {
  const { data, error } = await createAdminClient()
    .from('staff_invites')
    .select('business_id, name, email, role_title, status, expires_at, businesses(name)')
    .eq('token_hash', hashInviteToken(token))
    .maybeSingle();
  if (error) throw error;
  if (!data || data.status === 'revoked') throw new ApiError('INVITE_NOT_FOUND');
  // An accepted invite is settled; only `accept_staff_invite` may answer it (idempotent for the same user).
  if (data.status === 'accepted') {
    if (opts.allowAccepted) return data;
    throw new ApiError('INVITE_NOT_FOUND');
  }
  if (data.status === 'expired' || Date.parse(data.expires_at) <= Date.now())
    throw new ApiError('INVITE_EXPIRED');
  return data;
}

export async function lookupInvite(token: string): Promise<InviteLookupResponse> {
  const inv = await findInvite(token);
  return { name: inv.name, email: inv.email, role: inv.role_title, businessName: inv.businesses.name };
}

/** Validate + link in one transaction (`accept_staff_invite`). Returns the new staff id and its business. */
export async function acceptInvite(
  user: { id: string; email: string },
  input: AcceptInviteInput,
): Promise<{ staffId: string; businessId: string }> {
  const inv = await findInvite(input.token, { allowAccepted: true });
  // A joiner cannot upload before they belong to the business; only already-hosted shop images are allowed.
  assertOwnImage(input.profile.photoUrl, 'staff-photos', inv.business_id);
  const { data, error } = await createAdminClient().rpc('accept_staff_invite', {
    p_token_hash: hashInviteToken(input.token),
    p_user_id: user.id,
    p_email: user.email,
    p_profile: {
      display_name: input.profile.displayName,
      role_title: input.profile.role ?? null,
      photo_url: input.profile.photoUrl ?? null,
    },
    p_weekdays: input.hours.map((d) => {
      const { business_id: _b, staff_id: _s, ...row } = fromStaffDayHours(inv.business_id, '', d);
      return row;
    }),
  });
  if (error) throw error;
  return { staffId: data.id, businessId: data.business_id };
}
