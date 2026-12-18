import * as Sentry from '@sentry/nextjs';

import { scrubEvent, SENTRY_DATA_COLLECTION } from '@/lib/sentry-scrub';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0.1,
    beforeSend: scrubEvent,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
