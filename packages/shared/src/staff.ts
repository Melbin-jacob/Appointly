import { intlLocale, type Locale } from './i18n';
import type { StaffDayHours } from './schemas';

const dateFmt = (locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(intlLocale(locale), options);

/** Minutes from midnight → "9:00 a.m." in the locale's style. */
export function minutesLabel(m: number, locale: Locale): string {
  return dateFmt(locale, { timeStyle: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, 0, 1, 0, m)),
  );
}

/** Weekday (0 = Monday) → short name ("Mon", "lun."). 2024-01-01 was a Monday. */
export function weekdayShort(weekday: number, locale: Locale): string {
  return dateFmt(locale, { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, 0, 1 + weekday, 12)),
  );
}

/** Day list with runs collapsed: [0,1,2,3,4] → "Mon–Fri"; [0,2,3,4] → "Mon, Wed–Fri". */
function dayRuns(days: number[], locale: Locale): string {
  const out: string[] = [];
  for (let i = 0; i < days.length;) {
    let j = i;
    while (j + 1 < days.length && days[j + 1] === (days[j] ?? 0) + 1) j++;
    const a = weekdayShort(days[i] ?? 0, locale);
    const b = weekdayShort(days[j] ?? 0, locale);
    out.push(j - i >= 2 ? `${a}–${b}` : j > i ? `${a}, ${b}` : a);
    i = j + 1;
  }
  return out.join(', ');
}

/**
 * One-line weekly hours: "Mon–Fri · 9:00 a.m.–6:00 p.m." when every working day has the same times, else
 * the days with times per group ("Mon–Thu 9:00 a.m.–5:00 p.m. · Sat 10:00 a.m.–2:00 p.m."). `null` when the
 * staff member has no hours of their own (they follow the shop's) or works no days.
 */
export function hoursSummary(schedule: readonly StaffDayHours[], locale: Locale): string | null {
  const working = [...schedule].filter((d) => d.isWorking).sort((a, b) => a.weekday - b.weekday);
  if (working.length === 0) return null;
  const groups = new Map<string, number[]>();
  for (const d of working) {
    const key = `${minutesLabel(d.startMin, locale)}–${minutesLabel(d.endMin, locale)}`;
    groups.set(key, [...(groups.get(key) ?? []), d.weekday]);
  }
  if (groups.size === 1) {
    const [[range, days] = ['', []]] = [...groups.entries()];
    return `${dayRuns(days, locale)} · ${range}`;
  }
  return [...groups.entries()].map(([range, days]) => `${dayRuns(days, locale)} ${range}`).join(' · ');
}

/** Initials for the avatar fallback: "Devon K." → "DK", "Aisha" → "A". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Scale (w, h) to fit inside a `max`-pixel square, never upscaling. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  const s = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}
