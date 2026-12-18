import { describe, expect, it } from 'vitest';

import { canCancel, pendingRouting, showUpAction, TAB_QUERY } from './appointments';

const NOW = Date.parse('2026-12-18T15:00:00Z');
const ME = '00000000-0000-4000-8000-000000000001';
const DEVON = '00000000-0000-4000-8000-000000000002';
const later = '2026-12-18T20:00:00Z';
const earlier = '2026-12-18T10:00:00Z';

describe('pendingRouting', () => {
  const appt = { staffId: DEVON, holdExpiresAt: later, escalatedAt: null };

  it('waits for a staff member who has a login', () => {
    expect(pendingRouting(appt, { hasLogin: true }, ME, NOW)).toBe('waiting');
  });
  it('asks the owner once the request has escalated', () => {
    expect(pendingRouting({ ...appt, escalatedAt: earlier }, { hasLogin: true }, ME, NOW)).toBe('escalated');
  });
  it('lets the owner decide for staff without a login, unknown staff, or themself', () => {
    expect(pendingRouting(appt, { hasLogin: false }, ME, NOW)).toBe('decide');
    expect(pendingRouting(appt, undefined, ME, NOW)).toBe('decide');
    expect(pendingRouting(appt, { hasLogin: true }, DEVON, NOW)).toBe('decide');
  });
  it('treats a run-out hold as lapsed, whoever it is for', () => {
    expect(pendingRouting({ ...appt, holdExpiresAt: earlier }, { hasLogin: true }, ME, NOW)).toBe('lapsed');
    expect(pendingRouting({ ...appt, holdExpiresAt: earlier }, { hasLogin: false }, ME, NOW)).toBe('lapsed');
  });
});

describe('canCancel', () => {
  it('allows pending/confirmed bookings that have not started', () => {
    expect(canCancel({ status: 'pending', start: later }, NOW)).toBe(true);
    expect(canCancel({ status: 'accepted', start: later }, NOW)).toBe(true);
    expect(canCancel({ status: 'accepted', start: earlier }, NOW)).toBe(false);
    expect(canCancel({ status: 'completed', start: later }, NOW)).toBe(false);
  });
});

describe('showUpAction', () => {
  it('asks from start + 5 min, not before', () => {
    const start = new Date(NOW - 5 * 60_000).toISOString();
    expect(showUpAction({ status: 'accepted', start }, NOW)).toBe('ask');
    expect(showUpAction({ status: 'accepted', start }, NOW - 1)).toBeNull();
    expect(showUpAction({ status: 'pending', start }, NOW)).toBeNull();
  });
  it('lets the owner correct an answer', () => {
    expect(showUpAction({ status: 'completed', start: earlier }, NOW)).toBe('correct');
    expect(showUpAction({ status: 'no_show', start: earlier }, NOW)).toBe('correct');
  });
});

describe('TAB_QUERY', () => {
  it('lists every status exactly once', () => {
    const all = Object.values(TAB_QUERY).flatMap((t) => t.status);
    expect(new Set(all).size).toBe(all.length);
    expect(new Set(all)).toEqual(
      new Set(['pending', 'accepted', 'completed', 'no_show', 'declined', 'cancelled', 'expired']),
    );
  });
});
