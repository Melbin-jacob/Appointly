import { addDaysIso, type PublicBusiness } from '@appointly/shared';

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

/** `count` consecutive calendar dates from `today` ("YYYY-MM-DD"). */
export function nextDays(today: string, count = DAY_STRIP): string[] {
  return Array.from({ length: count }, (_, i) => addDaysIso(today, i));
}

const dayFmt = new Intl.DateTimeFormat('en-CA', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const longDayFmt = new Intl.DateTimeFormat('en-CA', { dateStyle: 'full', timeZone: 'UTC' });

function utcNoon(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1, d ?? 1, 12));
}

/** A calendar date (not an instant) → "Thu, Mar 11"; `long` → "Thursday, March 11, 2027". */
export function dayLabel(date: string, long = false): string {
  return (long ? longDayFmt : dayFmt).format(utcNoon(date));
}

/** An instant shown on the business clock, e.g. "Thursday, March 11, 2027 at 10:00 a.m.". */
export function whenLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'full', timeStyle: 'short', timeZone }).format(
    new Date(iso),
  );
}

/** "$45.00" in the service currency; null when there is no price. */
export function priceLabel(price: number | null, currency: string): string | null {
  if (price === null) return null;
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).format(price);
}
