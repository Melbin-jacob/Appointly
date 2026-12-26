import 'server-only';

import { toBookingSummary } from '@appointly/db';
import {
  ApiError,
  type BookingSummary,
  DEFAULT_LOCALE,
  format,
  getCopy,
  type Locale,
  type PublicBookingInput,
  type PublicReviewInput,
  type PublicWaitlistInput,
} from '@appointly/shared';
import { z } from 'zod';

import { track } from './analytics';
import { sendEmail } from './email';
import { log } from './log';
import { notifyLater } from './notify';
import { validatePublicSlot } from './public-availability';
import {
  generateEmailCode,
  hashEmailCode,
  hashManageToken,
  manageTokenFor,
  readVerificationToken,
  signVerificationToken,
} from './public-tokens';
import { clientKey } from './rate-limit';
import { createAdminClient } from './supabase';
import { verifyTurnstile } from './turnstile';

/**
 * Public (anonymous) writes. Visitors have no grants, so — like invite acceptance — these run with the
 * secret-key client and call SECURITY DEFINER functions that only `service_role` may execute. Every call
 * is gated first: Turnstile (code requests), a signed email verification (D-14), the manage-link token
 * (as an HMAC hash), and the slot itself (packages/availability; the EXCLUDE constraint settles races).
 */

const normEmail = (e: string) => e.trim().toLowerCase();

// ── D-14 email verification ────────────────────────────────────────────────────────────────────────
export async function startVerification(
  input: { businessSlug: string; email: string; turnstileToken: string },
  headers: Headers,
  locale: Locale = DEFAULT_LOCALE,
): Promise<void> {
  const ip = clientKey(headers);
  await verifyTurnstile(input.turnstileToken, ip === 'unknown' ? null : ip);
  const code = generateEmailCode();
  const { data, error } = await createAdminClient().rpc('start_email_verification', {
    p_slug: input.businessSlug,
    p_email: normEmail(input.email),
    p_code_hash: hashEmailCode(input.email, code),
  });
  if (error) throw error;
  const business = z.object({ business_name: z.string() }).parse(data).business_name;
  const values = { code, business };
  const sent = await sendEmail({
    to: input.email,
    subject: format(getCopy(locale).email.verifyCodeSubject, values),
    text: format(getCopy(locale).email.verifyCodeBody, values),
    kind: 'verify-code',
  });
  // Local development without an email provider: surface the code in the server log only.
  if (!sent && process.env.NODE_ENV === 'development') log('info', 'dev verification code', { code });
}

export async function checkVerification(input: {
  businessSlug: string;
  email: string;
  code: string;
}): Promise<string> {
  const { data, error } = await createAdminClient().rpc('check_email_verification', {
    p_slug: input.businessSlug,
    p_email: normEmail(input.email),
    p_code_hash: hashEmailCode(input.email, input.code),
  });
  if (error) throw error;
  const r = z
    .union([z.object({ ok: z.literal(true), business_id: z.string() }), z.object({ ok: z.literal(false) })])
    .parse(data);
  if (!r.ok) throw new ApiError('VERIFICATION_REQUIRED', 'That code is wrong or has expired');
  return signVerificationToken({ email: input.email, businessId: r.business_id });
}

function requireVerified(token: string, email: string, businessId: string): void {
  const v = readVerificationToken(token);
  if (!v || v.email !== normEmail(email) || v.businessId !== businessId) {
    throw new ApiError('VERIFICATION_REQUIRED');
  }
}

async function businessIdForSlug(slug: string): Promise<string> {
  const { data, error } = await createAdminClient()
    .from('businesses')
    .select('id')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError('BUSINESS_NOT_FOUND');
  return data.id;
}

// ── Bookings ───────────────────────────────────────────────────────────────────────────────────────
export async function createPublicBooking(
  input: PublicBookingInput,
  idempotencyKey: string,
  locale: Locale = DEFAULT_LOCALE,
): Promise<{ appointmentId: string; status: 'pending'; manageToken: string }> {
  const db = createAdminClient();
  const businessId = await businessIdForSlug(input.businessSlug);
  requireVerified(input.verificationToken, input.customer.email, businessId);
  try {
    await validatePublicSlot(db, {
      slug: input.businessSlug,
      serviceId: input.serviceId,
      staffId: input.staffId,
      start: input.start,
    });
  } catch (e) {
    // A retried request finds its own booking in the way: let the database replay it (or refuse it).
    if (!(e instanceof ApiError && e.code === 'SLOT_TAKEN')) throw e;
  }
  const id = crypto.randomUUID();
  const { data, error } = await db.rpc('public_create_booking', {
    p_id: id,
    p_slug: input.businessSlug,
    p_service_id: input.serviceId,
    p_staff_id: input.staffId,
    p_starts_at: new Date(input.start).toISOString(),
    p_customer: {
      name: input.customer.name,
      email: input.customer.email,
      phone: input.customer.phone ?? null,
      locale,
    },
    p_sms_consent: input.consent.sms ?? false,
    p_manage_token_hash: hashManageToken(manageTokenFor(id)),
    p_idempotency_key: idempotencyKey,
    ...(input.note ? { p_note: input.note } : {}),
  });
  if (error) throw error;
  const r = z.object({ id: z.string(), status: z.string(), replayed: z.boolean() }).parse(data);
  if (r.status !== 'pending') throw new ApiError('IDEMPOTENCY_CONFLICT');
  if (!r.replayed) {
    notifyLater('requested', r.id);
    track('first_booking', businessId, { source: 'online' });
  }
  return { appointmentId: r.id, status: 'pending', manageToken: manageTokenFor(r.id) };
}

export async function viewBooking(id: string, token: string): Promise<BookingSummary> {
  const { data, error } = await createAdminClient().rpc('public_booking_view', {
    p_id: id,
    p_token_hash: hashManageToken(token),
  });
  if (error) throw error;
  return toBookingSummary(data);
}

export async function cancelBooking(
  id: string,
  token: string,
  reason: string | null | undefined,
): Promise<{ status: 'cancelled'; lateCancel: boolean }> {
  const { data, error } = await createAdminClient().rpc('public_cancel_booking', {
    p_id: id,
    p_token_hash: hashManageToken(token),
    ...(reason ? { p_reason: reason } : {}),
  });
  if (error) throw error;
  const r = z.object({ late_cancel: z.boolean(), changed: z.boolean() }).parse(data);
  if (r.changed) notifyLater('cancelled_by_customer', id);
  return { status: 'cancelled', lateCancel: r.late_cancel };
}

export async function submitReview(input: PublicReviewInput): Promise<string> {
  const { data, error } = await createAdminClient().rpc('public_submit_review', {
    p_id: input.appointmentId,
    p_token_hash: hashManageToken(input.token),
    p_rating: input.rating,
    ...(input.comment ? { p_comment: input.comment } : {}),
  });
  if (error) throw error;
  return data;
}

// ── Waitlist ───────────────────────────────────────────────────────────────────────────────────────
export async function joinWaitlist(
  input: PublicWaitlistInput,
  locale: Locale = DEFAULT_LOCALE,
): Promise<string> {
  requireVerified(input.verificationToken, input.customer.email, await businessIdForSlug(input.businessSlug));
  const { data, error } = await createAdminClient().rpc('public_join_waitlist', {
    p_slug: input.businessSlug,
    p_service_id: input.serviceId,
    p_customer: {
      name: input.customer.name,
      email: input.customer.email,
      phone: input.customer.phone ?? null,
      locale,
    },
    p_date_from: input.dateFrom,
    ...(input.dateTo ? { p_date_to: input.dateTo } : {}),
    ...(input.staffId ? { p_staff_id: input.staffId } : {}),
    ...(input.preferredTime ? { p_preferred_time: input.preferredTime } : {}),
  });
  if (error) throw error;
  return data;
}
