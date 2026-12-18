import { scrubEvent } from '@appointly/shared';
import * as Sentry from '@sentry/react-native';

import { env } from './env';

/** No-op without a DSN (D-06). PII collection stays at the SDK default (off); events are scrubbed. */
export function initSentry(): void {
  if (!env.EXPO_PUBLIC_SENTRY_DSN) return;
  Sentry.init({
    dsn: env.EXPO_PUBLIC_SENTRY_DSN,
    tracesSampleRate: 0.1,
    beforeSend: (event) => scrubEvent(event),
  });
}
