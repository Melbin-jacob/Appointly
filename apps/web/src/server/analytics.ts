import 'server-only';

import { after } from 'next/server';

import { serverEnv } from './env';
import { log } from './log';
import { claim } from './notify';
import { createAdminClient } from './supabase';

/**
 * Product analytics (D-11, D-21): milestone events sent from the server to PostHog. No browser script, no
 * cookies. The distinct id is the business id and person profiles are off, so no customer or person data
 * leaves the app. Without NEXT_PUBLIC_POSTHOG_KEY nothing is sent.
 */
export type AnalyticsEvent =
  | 'signup'
  | 'first_service'
  | 'first_staff_invite'
  | 'invite_accepted'
  | 'first_booking'
  | 'trial_to_paid'
  | 'no_show_marked';

/** Events sent once per business (claimed in `notification_events`); the rest send every time. */
const ONCE = new Set<AnalyticsEvent>([
  'signup',
  'first_service',
  'first_staff_invite',
  'first_booking',
  'trial_to_paid',
]);

export async function capture(
  event: AnalyticsEvent,
  businessId: string,
  properties: Record<string, string | number | boolean> = {},
): Promise<void> {
  const env = serverEnv();
  const key = env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  if (
    ONCE.has(event) &&
    !(await claim(createAdminClient(), `analytics:${event}:${businessId}`, businessId))
  ) {
    return;
  }
  const host = env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';
  const res = await fetch(new URL('/i/v0/e/', host), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      api_key: key,
      event,
      distinct_id: businessId,
      properties: { ...properties, business_id: businessId, $process_person_profile: false },
    }),
  });
  if (!res.ok) log('warn', 'analytics event not accepted', { kind: event, status: res.status });
}

/** Fire and forget after the response, like `notifyLater`; never fails the request. */
export function track(
  event: AnalyticsEvent,
  businessId: string,
  properties?: Record<string, string | number | boolean>,
): void {
  const run = () =>
    capture(event, businessId, properties).catch((e: unknown) => {
      log('warn', 'analytics event failed', {
        kind: event,
        cause: e instanceof Error ? e.message : typeof e,
      });
    });
  try {
    after(run);
  } catch {
    void run();
  }
}
