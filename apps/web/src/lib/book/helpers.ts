import { addDaysIso, type Locale, type PublicBusiness } from '@appointly/shared';

import { dateFmt, numberFmt } from '@/lib/i18n/intl';

type Service = PublicBusiness['services'][number];
type Staff = PublicBusiness['staff'][number];

/** Days offered in the day strip (business-local calendar dates). */
export const DAY_STRIP = 14;

/** Team members who offer `serviceId`, in list order. */
export function staffFor(staff: readonly Staff[], serviceId: string | undefined): Staff[] {
  return serviceId ? staff.filter((s) => s.serviceIds.includes(serviceId)) : [];
}

/** Services that someone can do, grouped by category (uncategorised first), keeping list order. */
export function serviceGroups(
  services: readonly Service[],
  staff: readonly Staff[],
): [string | null, Service[]][] {
  const groups = new Map<string | null, Service[]>();
  for (const s of services) {
    if (staffFor(staff, s.id).length === 0) continue;
    const key = s.category?.trim() || null;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups.entries()].sort(([a], [b]) => (a === null ? -1 : b === null ? 1 : 0));
}

/**
 * Where a waitlist offer link (`?service=&date=&staff=`, D-20) opens the flow: that service on that day,
 * with that team member if they still offer it, else anyone. Null when the link no longer fits the page.
 */
export function offerStart(
  pub: PublicBusiness,
  q: { service?: string; date?: string; staff?: string },
  today: string,
): { serviceId: string; staffId: string | null; date: string } | null {
  const eligible = staffFor(pub.staff, q.service);
  if (
    eligible.length === 0 ||
    !q.service ||
    !q.date ||
    !/^\d{4}-\d{2}-\d{2}$/.test(q.date) ||
    q.date < today
  ) {
    return null;
  }
  return {
    serviceId: q.service,
    staffId: eligible.some((s) => s.id === q.staff) ? (q.staff ?? null) : null,
    date: q.date,
  };
}

/** `count` consecutive calendar dates from `today` ("YYYY-MM-DD"). */
export function nextDays(today: string, count = DAY_STRIP): string[] {
  return Array.from({ length: count }, (_, i) => addDaysIso(today, i));
}

function utcNoon(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1, 12));
}

/** A calendar date (not an instant) → "Thu, Mar 11"; `long` → "Thursday, March 11, 2027". */
export function dayLabel(date: string, locale: Locale, long = false): string {
  const options: Intl.DateTimeFormatOptions = long
    ? { dateStyle: 'full', timeZone: 'UTC' }
    : { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' };
  return dateFmt(locale, options).format(utcNoon(date));
}

/** An instant shown on the business clock, e.g. "Thursday, March 11, 2027 at 10:00 a.m.". */
export function whenLabel(iso: string, timeZone: string, locale: Locale): string {
  return dateFmt(locale, { dateStyle: 'full', timeStyle: 'short', timeZone }).format(new Date(iso));
}

/** "$45.00" in the service currency; null when there is no price. */
export function priceLabel(price: number | null, currency: string, locale: Locale): string | null {
  if (price === null) return null;
  return numberFmt(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(price);
}
