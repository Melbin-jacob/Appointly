import 'server-only';

import { type Copy, getCopy, type Locale, LOCALE_COOKIE, resolveLocale } from '@appointly/shared';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';

/**
 * The request's locale (D-19): the `locale` cookie (set by the language picker), else the browser's
 * `Accept-Language`. Cached per request.
 */
export const getLocale = cache(async (): Promise<Locale> => {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  return resolveLocale(jar.get(LOCALE_COOKIE)?.value, h.get('accept-language'));
});

/** Copy for the request's locale, for server components, metadata and route handlers. */
export async function getServerCopy(): Promise<Copy> {
  return getCopy(await getLocale());
}

/** The locale of an API request (route handlers): the `locale` cookie, else `Accept-Language`. */
export function requestLocale(req: { headers: Headers }): Locale {
  const cookie = req.headers
    .get('cookie')
    ?.split(';')
    .map((c) => c.trim().split('='))
    .find(([name]) => name === LOCALE_COOKIE)?.[1];
  return resolveLocale(cookie, req.headers.get('accept-language'));
}
