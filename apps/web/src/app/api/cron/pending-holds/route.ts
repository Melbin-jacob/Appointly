import { withCron } from '@/server/cron';
import { runPendingHolds } from '@/server/jobs/pending-holds';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** GET /api/cron/pending-holds — every 5 min: escalate 12 h-old requests to the owner, expire lapsed holds (D-02) (D-09; CRON_SECRET bearer). */
export const GET = withCron('pending-holds', async () => {
  const r = await runPendingHolds();
  return { escalated: r.escalated.length, expired: r.expired.length, more: r.more };
});
