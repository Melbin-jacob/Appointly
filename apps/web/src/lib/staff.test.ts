import { describe, expect, it } from 'vitest';

import { fitWithin, hoursSummary, initials } from './staff';

const day = (weekday: number, isWorking: boolean, startMin = 540, endMin = 1080) => ({
  weekday,
  isWorking,
  startMin,
  endMin,
});

describe('hoursSummary', () => {
  it('collapses a regular week', () => {
    const week = [0, 1, 2, 3, 4, 5, 6].map((d) => day(d, d < 5));
    expect(hoursSummary(week, 'en')).toBe('Mon–Fri · 9:00 a.m.–6:00 p.m.');
  });
  it('groups days by their times', () => {
    const week = [day(0, true), day(1, true), day(2, false), day(5, true, 600, 840)];
    expect(hoursSummary(week, 'en')).toBe('Mon, Tue 9:00 a.m.–6:00 p.m. · Sat 10:00 a.m.–2:00 p.m.');
  });
  it('uses the locale for day names and times', () => {
    const week = [0, 1, 2, 3, 4].map((d) => day(d, true));
    expect(hoursSummary(week, 'fr')).toMatch(/^lun\.?–ven\.? · 0?9 h 00–18 h 00$/);
  });
  it('is empty without working days', () => {
    expect(hoursSummary([], 'en')).toBeNull();
    expect(hoursSummary([day(0, false)], 'en')).toBeNull();
  });
});

describe('initials and fitWithin', () => {
  it('makes initials', () => {
    expect(initials('Devon K.')).toBe('DK');
    expect(initials(' aisha ')).toBe('A');
  });
  it('fits images into 256 px without upscaling', () => {
    expect(fitWithin(1024, 512, 256)).toEqual({ width: 256, height: 128 });
    expect(fitWithin(100, 80, 256)).toEqual({ width: 100, height: 80 });
  });
});
