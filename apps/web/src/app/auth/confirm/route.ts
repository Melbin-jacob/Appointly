import type { EmailOtpType } from '@supabase/supabase-js';
import { type NextRequest, NextResponse } from 'next/server';

import { isJoinPath, JOIN_RETURN_COOKIE } from '@/lib/join-return';
import { safeNext } from '@/lib/safe-next';
import { createCookieClient } from '@/server/supabase';

const OTP_TYPES: readonly EmailOtpType[] = [
  'signup',
  'email',
  'recovery',
  'email_change',
  'invite',
  'magiclink',
];

function isOtpType(v: string | null): v is EmailOtpType {
  return v !== null && (OTP_TYPES as readonly string[]).includes(v);
}

/**
 * Landing route for email links (signup confirmation, password recovery).
 * Supports the token-hash links from our email templates (works across browsers/devices) and PKCE `code`.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get('next'));
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  const code = searchParams.get('code');
  const supabase = await createCookieClient();

  let ok = false;
  if (tokenHash && isOtpType(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  const to = request.nextUrl.clone();
  to.search = '';
  // A new account created from an invite goes back to its join screen (see lib/join-return).
  const joinReturn = decodeURIComponent(request.cookies.get(JOIN_RETURN_COOKIE)?.value ?? '');
  if (ok) {
    to.pathname = type === 'signup' && isJoinPath(joinReturn) ? joinReturn : (next.split('?')[0] ?? '/admin');
  } else {
    to.pathname = '/login';
    to.searchParams.set('error', 'link');
  }
  const res = NextResponse.redirect(to);
  if (ok && joinReturn) res.cookies.delete({ name: JOIN_RETURN_COOKIE, path: '/auth' });
  return res;
}
