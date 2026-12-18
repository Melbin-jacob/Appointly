import { describe, expect, it } from 'vitest';

import { addDaysIso, fmtMin, isValidTimeZone, localDayRange, parseMin, zonedParts, zonedToUtc } from './time';

describe('fmtMin', () => {
  it.each([
    [0, '12:00 AM'],
    [540, '9:00 AM'],
    [720, '12:00 PM'],
    [1080, '6:00 PM'],
    [1260, '9:00 PM'],
    [1439, '11:59 PM'],
    [1440, '12:00 AM'],
  ])('%i → %s', (m, s) => {
    expect(fmtMin(m)).toBe(s);
  });
});

describe('parseMin', () => {
  it('parses 12-hour times', () => {
    expect(parseMin('9:00 AM')).toBe(540);
    expect(parseMin('12:30 am')).toBe(30);
    expect(parseMin('12:00 PM')).toBe(720);
    expect(parseMin('3:45 PM')).toBe(945);
  });
  it('parses 24-hour times', () => {
    expect(parseMin('21:30')).toBe(1290);
    expect(parseMin('24:00')).toBe(1440);
  });
  it('rejects nonsense', () => {
    expect(parseMin('13:00 PM')).toBeNull();
    expect(parseMin('24:30')).toBeNull();
    expect(parseMin('noon')).toBeNull();
  });
  it('round-trips with fmtMin', () => {
    for (let m = 0; m < 1440; m += 15) expect(parseMin(fmtMin(m))).toBe(m);
  });
});

describe('isValidTimeZone', () => {
  it('accepts IANA zones', () => {
    expect(isValidTimeZone('America/Toronto')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
  });
  it('rejects unknown zones and offsets', () => {
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('EST')).toBe(false);
  });
});

describe('zonedParts', () => {
  it('converts an instant to the business-local date and minute', () => {
    // 2027-01-04 14:30 UTC = 09:30 in Toronto (EST, UTC-5).
    expect(zonedParts(new Date(Date.UTC(2027, 0, 4, 14, 30)), 'America/Toronto')).toEqual({
      date: '2027-01-04',
      minute: 570,
    });
  });

  it('crosses midnight and follows DST', () => {
    // 2027-07-05 02:15 UTC = 22:15 on the 4th in Toronto (EDT, UTC-4).
    expect(zonedParts(new Date(Date.UTC(2027, 6, 5, 2, 15)), 'America/Toronto')).toEqual({
      date: '2027-07-04',
      minute: 1335,
    });
    expect(zonedParts(new Date(Date.UTC(2027, 0, 4, 0, 0)), 'Asia/Kolkata')).toEqual({
      date: '2027-01-04',
      minute: 330,
    });
  });

  it('reports midnight as minute 0', () => {
    expect(zonedParts(new Date(Date.UTC(2027, 0, 4, 5, 0)), 'America/Toronto').minute).toBe(0);
  });
});

describe('zonedToUtc', () => {
  it('inverts zonedParts in winter and summer', () => {
    expect(zonedToUtc('2027-01-04', 570, 'America/Toronto').toISOString()).toBe('2027-01-04T14:30:00.000Z');
    expect(zonedToUtc('2027-07-04', 1335, 'America/Toronto').toISOString()).toBe('2027-07-05T02:15:00.000Z');
    expect(zonedToUtc('2027-01-04', 330, 'Asia/Kolkata').toISOString()).toBe('2027-01-04T00:00:00.000Z');
  });

  it('round-trips every 15 minutes across a DST change day', () => {
    // 2027-11-07: Toronto falls back at 02:00.
    for (let m = 0; m < 1440; m += 15) {
      const instant = zonedToUtc('2027-11-07', m, 'America/Toronto');
      expect(zonedParts(instant, 'America/Toronto')).toEqual({ date: '2027-11-07', minute: m });
    }
  });

  it('maps a spring-forward gap to a real instant', () => {
    // 2027-03-14 02:30 does not exist in Toronto.
    const p = zonedParts(zonedToUtc('2027-03-14', 150, 'America/Toronto'), 'America/Toronto');
    expect(p.date).toBe('2027-03-14');
    expect([150, 210]).toContain(p.minute);
  });
});

describe('addDaysIso / localDayRange', () => {
  it('adds calendar days across month and year ends', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysIso('2026-12-18', -29)).toBe('2026-11-19');
  });

  it('bounds a local day in UTC, including the 23-hour DST day', () => {
    expect(localDayRange('2026-12-18', 'America/Toronto')).toEqual({
      from: '2026-12-18T05:00:00.000Z',
      to: '2026-12-19T05:00:00.000Z',
    });
    // Spring forward (8 March 2026 in Toronto): the day is 23 hours long.
    const r = localDayRange('2026-03-08', 'America/Toronto');
    expect(Date.parse(r.to) - Date.parse(r.from)).toBe(23 * 3_600_000);
  });
});
