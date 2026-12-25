import 'server-only';

import { toInvite } from '@appointly/db';
import {
  ApiError,
  BRAND,
  type CreateInviteInput,
  DEFAULT_LOCALE,
  format,
  getCopy,
  type Invite,
  type Locale,
} from '@appointly/shared';

import { sendEmail } from '../email';
import { generateInviteToken, hashInviteToken, inviteExpiry, inviteLink } from '../invite-token';
import type { Db } from '../supabase';

const INVITE_COLUMNS = 'id, business_id, name, email, role_title, status, expires_at, created_at';

/** Pending first, then newest. Owner only (RLS). */
export async function listInvites(db: Db, businessId: string): Promise<Invite[]> {
  const { data, error } = await db
    .from('staff_invites')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  const rank = (s: string) => (s === 'pending' ? 0 : 1);
  return data.map(toInvite).sort((a, b) => rank(a.status) - rank(b.status));
}

async function emailInvite(
  db: Db,
  businessId: string,
  invite: { name: string; email: string },
  link: string,
  locale: Locale,
) {
  const { data, error } = await db.from('businesses').select('name').eq('id', businessId).single();
  if (error) throw error;
  const values = { name: invite.name, business: data.name, product: BRAND.name, link };
  await sendEmail({
    kind: 'staff_invite',
    to: invite.email,
    subject: format(getCopy(locale).email.staffInviteSubject, values),
    text: format(getCopy(locale).email.staffInviteBody, values),
  });
}

export interface IssuedInvite {
  id: string;
  expiresAt: string;
  link: string;
}

/** Create a pending invite (owner, RLS) and email the personal link. The raw token exists only in the link. */
export async function createInvite(
  db: Db,
  businessId: string,
  userId: string,
  input: CreateInviteInput,
  /** The inviter's language: the invitee has no account (or saved language) yet. */
  locale: Locale = DEFAULT_LOCALE,
): Promise<IssuedInvite> {
  const token = generateInviteToken();
  const { data, error } = await db
    .from('staff_invites')
    .insert({
      business_id: businessId,
      token_hash: hashInviteToken(token),
      name: input.name,
      email: input.email,
      role_title: input.role ?? null,
      expires_at: inviteExpiry(),
      created_by: userId,
    })
    .select(INVITE_COLUMNS)
    .single();
  if (error) throw error;
  const link = inviteLink(token);
  await emailInvite(db, businessId, data, link, locale);
  return { id: data.id, expiresAt: data.expires_at, link };
}

/**
 * Resend = issue a fresh token (only the hash is stored, so the old link cannot be recovered) and a fresh
 * expiry. The previous link stops working. Pending or expired invites only.
 */
export async function resendInvite(
  db: Db,
  businessId: string,
  id: string,
  locale: Locale = DEFAULT_LOCALE,
): Promise<IssuedInvite> {
  const token = generateInviteToken();
  const { data, error } = await db
    .from('staff_invites')
    .update({ token_hash: hashInviteToken(token), expires_at: inviteExpiry(), status: 'pending' })
    .eq('id', id)
    .eq('business_id', businessId)
    .in('status', ['pending', 'expired'])
    .select(INVITE_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw await missingOrSettled(db, businessId, id);
  const link = inviteLink(token);
  await emailInvite(db, businessId, data, link, locale);
  return { id: data.id, expiresAt: data.expires_at, link };
}

/** Revoke a pending/expired invite; its link stops working. */
export async function revokeInvite(db: Db, businessId: string, id: string): Promise<void> {
  const { data, error } = await db
    .from('staff_invites')
    .update({ status: 'revoked' })
    .eq('id', id)
    .eq('business_id', businessId)
    .in('status', ['pending', 'expired'])
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw await missingOrSettled(db, businessId, id);
}

/** 404 when the invite is not visible to this owner; 409 when it was already accepted/revoked. */
async function missingOrSettled(db: Db, businessId: string, id: string): Promise<ApiError> {
  const { data } = await db
    .from('staff_invites')
    .select('status')
    .eq('id', id)
    .eq('business_id', businessId)
    .maybeSingle();
  return data
    ? new ApiError('CONFLICT', `Invite is already ${data.status}`)
    : new ApiError('INVITE_NOT_FOUND');
}
