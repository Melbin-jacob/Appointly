import { describe, expect, it } from 'vitest';

import { eligibleStaff, isSlotError } from './booking-form';

const staff = [
  { id: 'a', isActive: true },
  { id: 'b', isActive: true },
  { id: 'c', isActive: false },
];

describe('eligibleStaff', () => {
  it('offers every active member for "any" services', () => {
    expect(eligibleStaff({ staffMode: 'any', staffIds: [] }, staff)).toEqual(['a', 'b']);
  });
  it('offers only the selected, active members otherwise', () => {
    expect(eligibleStaff({ staffMode: 'selected', staffIds: ['b', 'c'] }, staff)).toEqual(['b']);
  });
  it('offers nobody without a service', () => {
    expect(eligibleStaff(undefined, staff)).toEqual([]);
  });
});

describe('isSlotError', () => {
  it('recognises the availability errors only', () => {
    expect(isSlotError('SLOT_TAKEN')).toBe(true);
    expect(isSlotError('STAFF_OFF')).toBe(true);
    expect(isSlotError('VALIDATION')).toBe(false);
  });
});
