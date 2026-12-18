import { withCron } from '@/server/cron';
import { runTrialExpiry } from '@/server/jobs/scheduled';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** GET /api/cron/trial-expiry — daily: ended trials become restricted; owners are told (D-09; CRON_SECRET bearer). */
export const GET = withCron('trial-expiry', () => runTrialExpiry());
