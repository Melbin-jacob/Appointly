import { withCron } from '@/server/cron';
import { runReminders } from '@/server/jobs/scheduled';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** GET /api/cron/reminders — hourly: reminders for accepted bookings starting within 24 h (D-09; CRON_SECRET bearer). */
export const GET = withCron('reminders', () => runReminders());
