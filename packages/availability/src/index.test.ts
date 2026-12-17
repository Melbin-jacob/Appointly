import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  bizFor,
  type Busy,
  freeStarts,
  type Hours,
  type SlotMinutes,
  type StaffWeekday,
  staffWindow,
  validateBooking,
  type WeekdayHours,
  weekdayOf,
} from './index';

const h = (hh: number, mm = 0) => hh * 60 + mm;
const open = (o: number, c: number): WeekdayHours => ({ isOpen: true, openMin: o, closeMin: c });
const closed: WeekdayHours = { isOpen: false, openMin: h(9), closeMin: h(18) };
/** Default shop: Mon–Sat 9–6, Sunday closed (PRD §2.3). */
const DEFAULT_WEEK: WeekdayHours[] = [...Array.from({ length: 6 }, () => open(h(9), h(18))), closed];

// 2026-10-19 is a Monday.
const MON = '2026-10-19';
const THU = '2026-10-22';
const FRI = '2026-10-23';
const SAT = '2026-10-24';
const SUN = '2026-10-25';

function starts(r: ReturnType<typeof freeStarts>): number[] {
  if (r.kind !== 'ok') throw new Error(`expected ok, got ${r.kind}`);
  return r.starts;
}

describe('weekdayOf', () => {
  it('uses 0 = Monday', () => {
    expect(weekdayOf(MON)).toBe(0);
    expect(weekdayOf(SUN)).toBe(6);
    expect(weekdayOf('2024-02-29')).toBe(3);
  });
  it('rejects bad input', () => {
    expect(() => weekdayOf('Oct 21')).toThrow(RangeError);
  });
});

describe('bizFor', () => {
  it('uses weekday hours', () => {
    expect(bizFor(MON, DEFAULT_WEEK)).toEqual({ on: true, open: h(9), close: h(18) });
  });
  it('treats Sunday as closed by default', () => {
    expect(bizFor(SUN, DEFAULT_WEEK).on).toBe(false);
  });
  it('lets a special day win over the weekday', () => {
    const special = [{ day: FRI, isClosed: false, openMin: h(12), closeMin: h(20), note: 'Late opening' }];
    expect(bizFor(FRI, DEFAULT_WEEK, special)).toEqual({
      on: true,
      open: h(12),
      close: h(20),
      note: 'Late opening',
    });
    expect(
      bizFor(SUN, DEFAULT_WEEK, [{ day: SUN, isClosed: false, openMin: h(10), closeMin: h(14) }]).on,
    ).toBe(true);
  });
  it('closes on a closed special day with its note', () => {
    expect(bizFor(MON, DEFAULT_WEEK, [{ day: MON, isClosed: true, note: 'Stat holiday' }])).toMatchObject({
      on: false,
      note: 'Stat holiday',
    });
  });
});

describe('staffWindow', () => {
  const sched: StaffWeekday[] = Array.from({ length: 7 }, (_, i) => ({
    isWorking: i !== 2,
    startMin: h(10),
    endMin: h(17),
  }));
  it('returns undefined without a personal schedule', () => {
    expect(staffWindow(MON, undefined)).toBeUndefined();
  });
  it('reports time off before anything else', () => {
    expect(staffWindow(MON, sched, [{ fromDay: '2026-10-18', toDay: '2026-10-20' }])).toEqual({
      working: false,
      reason: 'time_off',
    });
  });
  it('reports a non-working weekday', () => {
    expect(staffWindow('2026-10-21', sched)).toEqual({ working: false, reason: 'not_working' });
  });
  it('returns the window', () => {
    expect(staffWindow(MON, sched)).toEqual({ working: true, start: h(10), end: h(17) });
  });
});

describe('freeStarts — prototype test cases (HANDOFF §6.1)', () => {
  const shop = bizFor(MON, DEFAULT_WEEK);

  it('Marcus busy 3:30–5:00 PM, 30-min service', () => {
    const r = freeStarts({ shop, slot: 30, duration: 30, busy: [{ start: h(15, 30), end: h(17) }] });
    const s = starts(r);
    expect(s).toEqual(expect.arrayContaining([h(14), h(14, 30), h(17)]));
    for (const blocked of [h(15, 30), h(16), h(16, 30)]) expect(s).not.toContain(blocked);
    expect(s).not.toContain(h(16, 15));
  });

  it('45-min grid from 9:00 → 9:00, 9:45, 10:30, 11:15', () => {
    const s = starts(freeStarts({ shop, slot: 45, duration: 45, busy: [] }));
    expect(s.slice(0, 4)).toEqual([h(9), h(9, 45), h(10, 30), h(11, 15)]);
  });

  it('Fri special day 12–8 → 12:00 PM … 7:30 PM for a 30-min service', () => {
    const fri = bizFor(FRI, DEFAULT_WEEK, [{ day: FRI, isClosed: false, openMin: h(12), closeMin: h(20) }]);
    const s = starts(freeStarts({ shop: fri, slot: 30, duration: 30, busy: [] }));
    expect(s[0]).toBe(h(12));
    expect(s.at(-1)).toBe(h(19, 30));
  });

  it('Sat 10–4 → last start 3:30 PM', () => {
    const week = [...DEFAULT_WEEK];
    week[5] = open(h(10), h(16));
    const s = starts(freeStarts({ shop: bizFor(SAT, week), slot: 30, duration: 30, busy: [] }));
    expect(s[0]).toBe(h(10));
    expect(s.at(-1)).toBe(h(15, 30));
  });

  it('closed Thursday and Sunday → closed', () => {
    const week = [...DEFAULT_WEEK];
    week[3] = closed;
    expect(freeStarts({ shop: bizFor(THU, week), slot: 30, duration: 30, busy: [] }).kind).toBe('closed');
    expect(freeStarts({ shop: bizFor(SUN, week), slot: 30, duration: 30, busy: [] }).kind).toBe('closed');
  });

  it('close at 9 PM → 24 slots, last 8:30 PM', () => {
    const s = starts(
      freeStarts({ shop: { on: true, open: h(9), close: h(21) }, slot: 30, duration: 30, busy: [] }),
    );
    expect(s).toHaveLength(24);
    expect(s.at(-1)).toBe(h(20, 30));
  });

  it('3:45 PM 30-min haircut on a 4:00 close is blocked', () => {
    const early: Hours = { on: true, open: h(9), close: h(16) };
    expect(validateBooking({ shop: early, busy: [], start: h(15, 45), duration: 30 })).toEqual({
      ok: false,
      code: 'OUTSIDE_HOURS',
      detail: 'shop',
    });
    expect(starts(freeStarts({ shop: early, slot: 15, duration: 30, busy: [] }))).not.toContain(h(15, 45));
  });

  it('labels off-grid starts right after a booking', () => {
    const r = freeStarts({ shop, slot: 30, duration: 30, busy: [{ start: h(10), end: h(10, 45) }] });
    expect(r.kind === 'ok' && r.afterBooking).toEqual([h(10, 45)]);
  });

  it('intersects with the staff window and reports staff off', () => {
    const s = starts(
      freeStarts({
        shop,
        slot: 30,
        duration: 60,
        staff: { working: true, start: h(11), end: h(14) },
        busy: [],
      }),
    );
    expect(s).toEqual([h(11), h(11, 30), h(12), h(12, 30), h(13)]);
    expect(
      freeStarts({ shop, slot: 30, duration: 30, staff: { working: false, reason: 'time_off' }, busy: [] }),
    ).toEqual({
      kind: 'staff_off',
      reason: 'time_off',
    });
  });

  it('rejects non-positive durations', () => {
    expect(() => freeStarts({ shop, slot: 30, duration: 0, busy: [] })).toThrow(RangeError);
  });
});

describe('validateBooking', () => {
  const shop: Hours = { on: true, open: h(9), close: h(18) };
  it('accepts a free slot', () => {
    expect(validateBooking({ shop, busy: [], start: h(10), duration: 30 })).toEqual({ ok: true });
  });
  it('reports SLOT_TAKEN on overlap (Marcus 4:15 PM)', () => {
    expect(
      validateBooking({ shop, busy: [{ start: h(15, 30), end: h(17) }], start: h(16, 15), duration: 30 }).ok,
    ).toBe(false);
  });
  it('allows back-to-back bookings', () => {
    expect(
      validateBooking({ shop, busy: [{ start: h(9), end: h(10) }], start: h(10), duration: 30 }),
    ).toEqual({ ok: true });
  });
  it('reports SHOP_CLOSED and STAFF_OFF', () => {
    expect(
      validateBooking({ shop: { on: false, open: 0, close: 0 }, busy: [], start: h(10), duration: 30 }).ok,
    ).toBe(false);
    expect(
      validateBooking({
        shop,
        staff: { working: false, reason: 'not_working' },
        busy: [],
        start: h(10),
        duration: 30,
      }),
    ).toEqual({ ok: false, code: 'STAFF_OFF', detail: 'not_working' });
  });
  it('enforces the staff window', () => {
    expect(
      validateBooking({
        shop,
        staff: { working: true, start: h(12), end: h(16) },
        busy: [],
        start: h(11),
        duration: 30,
      }),
    ).toEqual({
      ok: false,
      code: 'OUTSIDE_HOURS',
      detail: 'staff',
    });
  });
});

describe('freeStarts — properties', () => {
  const slotArb = fc.constantFrom<SlotMinutes>(15, 30, 45, 60);
  const shopArb = fc
    .tuple(fc.integer({ min: 0, max: 22 * 60 }), fc.integer({ min: 30, max: 14 * 60 }))
    .map(([o, len]): Hours => ({ on: true, open: o, close: Math.min(1440, o + len) }));
  const busyArb = fc.array(
    fc
      .tuple(fc.integer({ min: 0, max: 1430 }), fc.integer({ min: 5, max: 180 }))
      .map(([s, d]): Busy => ({ start: s, end: Math.min(1440, s + d) })),
    { maxLength: 8 },
  );

  it('every start lies within hours and overlaps no busy block', () => {
    fc.assert(
      fc.property(
        shopArb,
        slotArb,
        fc.integer({ min: 5, max: 240 }),
        busyArb,
        (shop, slot, duration, busy) => {
          const r = freeStarts({ shop, slot, duration, busy });
          if (r.kind !== 'ok') return false;
          return r.starts.every(
            (m) =>
              m >= shop.open &&
              m + duration <= shop.close &&
              busy.every((b) => !(m < b.end && m + duration > b.start)),
          );
        },
      ),
    );
  });

  it('starts are sorted, unique, and each passes validateBooking', () => {
    fc.assert(
      fc.property(
        shopArb,
        slotArb,
        fc.integer({ min: 5, max: 240 }),
        busyArb,
        (shop, slot, duration, busy) => {
          const r = freeStarts({ shop, slot, duration, busy });
          if (r.kind !== 'ok') return false;
          const sorted = r.starts.every((m, i, arr) => i === 0 || (arr[i - 1] ?? -1) < m);
          return sorted && r.starts.every((start) => validateBooking({ shop, busy, start, duration }).ok);
        },
      ),
    );
  });

  it('every grid step that validates is offered', () => {
    fc.assert(
      fc.property(
        shopArb,
        slotArb,
        fc.integer({ min: 5, max: 240 }),
        busyArb,
        (shop, slot, duration, busy) => {
          const r = freeStarts({ shop, slot, duration, busy });
          if (r.kind !== 'ok') return false;
          for (let m = shop.open; m < shop.close; m += slot) {
            if (validateBooking({ shop, busy, start: m, duration }).ok && !r.starts.includes(m)) return false;
          }
          return true;
        },
      ),
    );
  });
});
