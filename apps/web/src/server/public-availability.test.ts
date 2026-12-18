import type { AvailabilityInputs } from '@appointly/db';
import { describe, expect, it } from 'vitest';

import { computeAvailability } from './public-availability';

const week = (isOpen = true) =>
  Array.from({ length: 7 }, (_, d) => ({ isOpen: isOpen && d < 6, openMin: 540, closeMin: 660 }));

function inputs(over: Partial<AvailabilityInputs> = {}): AvailabilityInputs {
  return {
    businessId: 'b',
    timezone: 'America/Toronto',
    slotMinutes: 30,
    acceptingBookings: true,
    durationMins: 30,
    weekdays: week(),
    specialDay: null,
    staff: [
      { id: 'devon', week: null, off: false, busy: [] },
      { id: 'aisha', week: null, off: false, busy: [] },
    ],
    ...over,
  };
}

const PAST = Date.parse('2020-01-01T00:00:00Z');
const MON = '2027-01-04'; // Monday; Toronto = UTC-5

describe('computeAvailability', () => {
  it('lists grid starts in business-local time as UTC instants', () => {
    const r = computeAvailability(
      inputs({ staff: [{ id: 'devon', week: null, off: false, busy: [] }] }),
      MON,
      PAST,
    );
    expect(r.status).toBe('ok');
    expect(r.slots.map((s) => s.start)).toEqual([
      '2027-01-04T14:00:00.000Z',
      '2027-01-04T14:30:00.000Z',
      '2027-01-04T15:00:00.000Z',
      '2027-01-04T15:30:00.000Z',
    ]);
  });

  it('merges staff, preferring the less busy one, and offers "right after" starts', () => {
    const r = computeAvailability(
      inputs({
        staff: [
          // Devon busy 9:00–9:45 local; Aisha free.
          {
            id: 'devon',
            week: null,
            off: false,
            busy: [{ start: '2027-01-04T14:00:00Z', end: '2027-01-04T14:45:00Z' }],
          },
          { id: 'aisha', week: null, off: false, busy: [] },
        ],
      }),
      MON,
      PAST,
    );
    expect(r.slots.find((s) => s.start === '2027-01-04T14:00:00.000Z')?.staffId).toBe('aisha');
    expect(r.slots.find((s) => s.start === '2027-01-04T14:45:00.000Z')).toEqual({
      start: '2027-01-04T14:45:00.000Z',
      staffId: 'devon',
      afterBooking: true,
    });
  });

  it('reports closed days (special day wins) and staff off', () => {
    expect(computeAvailability(inputs(), '2027-01-10', PAST)).toMatchObject({ status: 'closed', slots: [] });
    expect(
      computeAvailability(
        inputs({ specialDay: { day: MON, isClosed: true, openMin: null, closeMin: null, note: 'Holiday' } }),
        MON,
        PAST,
      ),
    ).toEqual({ date: MON, status: 'closed', note: 'Holiday', slots: [] });
    expect(
      computeAvailability(inputs({ staff: [{ id: 'devon', week: null, off: true, busy: [] }] }), MON, PAST)
        .status,
    ).toBe('staff_off');
  });

  it('drops times that have passed', () => {
    const r = computeAvailability(inputs(), MON, Date.parse('2027-01-04T15:00:00Z'));
    expect(r.slots.map((s) => s.start)).toEqual(['2027-01-04T15:30:00.000Z']);
  });

  it("uses the staff member's own week", () => {
    const own = Array.from({ length: 7 }, () => ({ isWorking: true, startMin: 600, endMin: 660 }));
    const r = computeAvailability(
      inputs({ staff: [{ id: 'devon', week: own, off: false, busy: [] }] }),
      MON,
      PAST,
    );
    expect(r.slots.map((s) => s.start)).toEqual(['2027-01-04T15:00:00.000Z', '2027-01-04T15:30:00.000Z']);
  });
});
