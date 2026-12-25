import type { WaitlistEntry } from '@appointly/shared';
import { format, type Messages } from '@appointly/shared/copy';

import { dayLabel } from './book/helpers';

/** "From Thu, Mar 11" (open-ended), "Thu, Mar 11" (one day) or "Thu, Mar 11 – Sat, Mar 13". */
export function wantedDates(e: Pick<WaitlistEntry, 'dateFrom' | 'dateTo'>, t: Messages): string {
  if (e.dateTo === null) return format(t.waitlist.from, { date: dayLabel(e.dateFrom, t.locale) });
  if (e.dateTo === e.dateFrom) return dayLabel(e.dateFrom, t.locale);
  return format(t.waitlist.range, { from: dayLabel(e.dateFrom, t.locale), to: dayLabel(e.dateTo, t.locale) });
}
