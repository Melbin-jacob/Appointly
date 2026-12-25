import 'server-only';

import { serverEnv } from './env';

/** The public booking page for a business (`/book/[slug]`). */
export function bookingLink(slug: string): string {
  return new URL(`/book/${encodeURIComponent(slug)}`, serverEnv().NEXT_PUBLIC_APP_URL).toString();
}

/** The embed snippet for the shop's own website (packages/widget, served at `/widget.js`). */
export function widgetSnippet(slug: string): string {
  const src = new URL('/widget.js', serverEnv().NEXT_PUBLIC_APP_URL).toString();
  return `<script src="${src}" data-slug="${encodeURIComponent(slug)}" async></script>`;
}
