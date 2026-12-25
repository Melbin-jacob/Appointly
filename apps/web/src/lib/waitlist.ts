import type { WaitlistEntry } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';

import { dayLabel } from './book/helpers';

/** "From Thu, Mar 11" (open-ended), "Thu, Mar 11" (one day) or "Thu, Mar 11 – Sat, Mar 13". */
export function wantedDates(e: Pick<WaitlistEntry, 'dateFrom' | 'dateTo'>): string {
  if (e.dateTo === null) return format(en.waitlist.from, { date: dayLabel(e.dateFrom) });
  if (e.dateTo === e.dateFrom) return dayLabel(e.dateFrom);
  return format(en.waitlist.range, { from: dayLabel(e.dateFrom), to: dayLabel(e.dateTo) });
}
