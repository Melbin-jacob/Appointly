import type { BrowserOptions, ErrorEvent } from '@sentry/nextjs';

type DataCollection = NonNullable<BrowserOptions['dataCollection']>;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /\+?\d[\d ()\-.]{7,}\d/g;

function scrubText(s: string): string {
  return s.replace(EMAIL, '[email]').replace(PHONE, '[phone]');
}

/**
 * Strip customer/staff PII before anything leaves the process (PIPEDA / Law 25). We keep ids and request
 * ids only: no request bodies, cookies, headers, query strings or user emails.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
    if (event.request.url) event.request.url = event.request.url.split('?')[0] ?? event.request.url;
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : {};
  if (event.message) event.message = scrubText(event.message);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubText(ex.value);
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((b) => ({
      ...b,
      ...(b.message ? { message: scrubText(b.message) } : {}),
      data: {},
    }));
  }
  return event;
}

/** Collect nothing personal by default (Sentry v11 `dataCollection`); `scrubEvent` is the second layer. */
export const SENTRY_DATA_COLLECTION: DataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
};
