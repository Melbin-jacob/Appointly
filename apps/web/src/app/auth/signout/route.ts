import { type NextRequest, NextResponse } from 'next/server';

import { createCookieClient } from '@/server/supabase';

/** POST only (a GET sign-out link could be triggered cross-site). */
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && origin !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const supabase = await createCookieClient();
  await supabase.auth.signOut();
  const to = request.nextUrl.clone();
  to.pathname = '/login';
  to.search = '';
  return NextResponse.redirect(to, { status: 303 });
}
