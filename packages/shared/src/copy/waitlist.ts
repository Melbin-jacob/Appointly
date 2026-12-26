import { intlLocale, type Locale } from '../i18n';
import type { WaitlistEntry } from '../schemas';
import { format } from './format';
import type { Messages } from './messages';

/** A calendar date (not an instant) → "Thu, Mar 11". */
const dayLabel = (date: string, locale: Locale) =>
  new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));

/** "From Thu, Mar 11" (open-ended), "Thu, Mar 11" (one day) or "Thu, Mar 11 – Sat, Mar 13". */
export function wantedDates(e: Pick<WaitlistEntry, 'dateFrom' | 'dateTo'>, t: Messages): string {
  if (e.dateTo === null) return format(t.waitlist.from, { date: dayLabel(e.dateFrom, t.locale) });
  if (e.dateTo === e.dateFrom) return dayLabel(e.dateFrom, t.locale);
  return format(t.waitlist.range, { from: dayLabel(e.dateFrom, t.locale), to: dayLabel(e.dateTo, t.locale) });
}
