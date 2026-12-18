import { withCron } from '@/server/cron';
import { runShowupPrompts } from '@/server/jobs/scheduled';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** GET /api/cron/showup-prompts — every 5 min: ask the assigned staff member whether the client showed up (D-09; CRON_SECRET bearer). */
export const GET = withCron('showup-prompts', () => runShowupPrompts());
