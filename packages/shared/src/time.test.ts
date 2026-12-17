import { describe, expect, it } from 'vitest';

import { fmtMin, isValidTimeZone, parseMin } from './time';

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
