import { withCron } from '@/server/cron';
import { runPushReceipts } from '@/server/jobs/scheduled';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** GET /api/cron/push-receipts — hourly: check Expo push receipts and prune dead devices (D-09; CRON_SECRET bearer). */
export const GET = withCron('push-receipts', () => runPushReceipts());
