/** Minutes after midnight → "9:00 AM" (port of prototype `_fmtMin`; 1440 renders as 12:00 AM). */
export function fmtMin(m: number): string {
  const h = Math.floor(m / 60);
  const hh = h % 12 || 12;
  const mm = String(m % 60).padStart(2, '0');
  const ampm = h < 12 || m >= 1440 ? 'AM' : 'PM';
  return `${hh}:${mm} ${ampm}`;
}

/** "9:00 AM" / "21:30" → minutes after midnight, or null when unparseable. */
export function parseMin(text: string): number | null {
  const t = text.trim();
  const ampm = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(t);
  if (ampm) {
    const [, hs, ms, ap] = ampm;
    const h = Number(hs);
    const m = Number(ms);
    if (h < 1 || h > 12 || m > 59) return null;
    return ((h % 12) + ((ap ?? '').toUpperCase() === 'PM' ? 12 : 0)) * 60 + m;
  }
  const h24 = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (h24) {
    const h = Number(h24[1]);
    const m = Number(h24[2]);
    if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
    return h * 60 + m;
  }
  return null;
}

/** True when `tz` is an IANA zone the runtime knows. */
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz.includes('/') || tz === 'UTC';
  } catch {
    return false;
  }
}

const zonedFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * An instant's calendar date (`YYYY-MM-DD`) and minutes after midnight in an IANA time zone — the inputs
 * `packages/availability` works with. Uses the runtime's tz database (Intl), so DST is handled.
 */
export function zonedParts(instant: Date, timeZone: string): { date: string; minute: number } {
  let f = zonedFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    zonedFormatters.set(timeZone, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(instant)) p[part.type] = part.value;
  return {
    date: `${p.year ?? ''}-${p.month ?? ''}-${p.day ?? ''}`,
    minute: Number(p.hour) * 60 + Number(p.minute),
  };
}

/**
 * Business-local calendar date + minutes after midnight → UTC instant (inverse of `zonedParts`). Converges in
 * two steps across DST changes; a wall time skipped by a spring-forward gap maps to the instant just after it.
 */
export function zonedToUtc(date: string, minute: number, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const wall = Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1, 0, minute);
  let guess = wall;
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(new Date(guess), timeZone);
    const [py, pm, pd] = p.date.split('-').map(Number);
    const seen = Date.UTC(py ?? 0, (pm ?? 1) - 1, pd ?? 1, 0, p.minute);
    const diff = wall - seen;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** Calendar-date arithmetic on `YYYY-MM-DD` (no time zone involved; DST cannot shift it). */
export function addDaysIso(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** UTC instants bounding a business-local calendar day: `[from, to)`, correct across DST changes. */
export function localDayRange(date: string, timeZone: string): { from: string; to: string } {
  return {
    from: zonedToUtc(date, 0, timeZone).toISOString(),
    to: zonedToUtc(addDaysIso(date, 1), 0, timeZone).toISOString(),
  };
}

/** Minutes from midnight ↔ the `HH:MM` value of `<input type="time">` (24 h, what the browser submits). */
export function minToTimeInput(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** `HH:MM` (or `HH:MM:SS`) → minutes; `NaN` for anything else so the schema reports it. */
export function timeInputToMin(value: string): number {
  const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!m) return Number.NaN;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  return h < 24 && mm < 60 ? h * 60 + mm : Number.NaN;
}
