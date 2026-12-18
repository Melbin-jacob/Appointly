import { describe, expect, it } from 'vitest';

import { dashboardWindows } from './dashboard';

describe('dashboardWindows', () => {
  it('uses the business-local date, not the UTC one', () => {
    // 02:30 UTC on 19 Dec is still 18 Dec in Toronto (UTC−5).
    const w = dashboardWindows(new Date('2026-12-19T02:30:00Z'), 'America/Toronto');
    expect(w.today).toBe('2026-12-18');
    expect(w.todayFrom).toBe('2026-12-18T05:00:00.000Z');
    expect(w.todayTo).toBe('2026-12-19T05:00:00.000Z');
    expect(w.upcomingFrom).toBe('2026-12-19T02:30:00.000Z');
    expect(w.upcomingTo).toBe('2026-12-26T05:00:00.000Z');
    expect(w.last30From).toBe('2026-11-19');
  });

  it('handles zones ahead of UTC', () => {
    const w = dashboardWindows(new Date('2026-12-18T23:30:00Z'), 'Asia/Kolkata');
    expect(w.today).toBe('2026-12-19');
    expect(w.todayFrom).toBe('2026-12-18T18:30:00.000Z');
  });
});
