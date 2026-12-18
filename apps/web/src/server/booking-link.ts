import 'server-only';

import { serverEnv } from './env';

/** The public booking page for a business (`/book/[slug]`). */
export function bookingLink(slug: string): string {
  return new URL(`/book/${encodeURIComponent(slug)}`, serverEnv().NEXT_PUBLIC_APP_URL).toString();
}
