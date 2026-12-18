import { withCron } from '@/server/cron';
import { runExpireInvites } from '@/server/jobs/scheduled';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** GET /api/cron/expire-invites — daily: expire staff invites past their expiry (D-09; CRON_SECRET bearer). */
export const GET = withCron('expire-invites', () => runExpireInvites());
