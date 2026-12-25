/**
 * Sign-up from an invite (`/join/[token]` → `/signup?next=/join/…`): the confirmation email always links to
 * `/auth/confirm?next=/onboarding` (one template for everyone), so the join path is remembered in a short-lived
 * cookie scoped to `/auth` and the confirm route returns there instead. Opening the email on another device
 * just lands on onboarding; the invite link still works after signing in.
 */
export const JOIN_RETURN_COOKIE = 'join_return';
export const JOIN_RETURN_MAX_AGE = 86_400;

const JOIN_PATH = /^\/join\/[A-Za-z0-9_-]{16,128}$/;

/** Only an exact `/join/<token>` path (no query, no other route) is ever remembered or followed. */
export function isJoinPath(v: string | null | undefined): v is string {
  return typeof v === 'string' && JOIN_PATH.test(v);
}

/** Client: remember where to go after email confirmation (call before `auth.signUp`). */
export function rememberJoinReturn(path: string): void {
  if (!isJoinPath(path)) return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${JOIN_RETURN_COOKIE}=${encodeURIComponent(path)}; Path=/auth; Max-Age=${String(JOIN_RETURN_MAX_AGE)}; SameSite=Lax${secure}`;
}
