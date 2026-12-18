import * as Sentry from '@sentry/nextjs';

import { scrubEvent, SENTRY_DATA_COLLECTION } from '@/lib/sentry-scrub';

/** Server/edge Sentry init — no-op without SENTRY_DSN (D-06). */
export function register(): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({ dsn, dataCollection: SENTRY_DATA_COLLECTION, tracesSampleRate: 0.1, beforeSend: scrubEvent });
}

export const onRequestError = Sentry.captureRequestError;
