import { describe, expect, it } from 'vitest';

import { wantedDates } from './waitlist';

describe('wantedDates', () => {
  it('reads open-ended, single-day and ranged requests', () => {
    expect(wantedDates({ dateFrom: '2027-03-11', dateTo: null })).toMatch(/^From Thu.*Mar.*11/);
    expect(wantedDates({ dateFrom: '2027-03-11', dateTo: '2027-03-11' })).toMatch(/^Thu.*Mar.*11$/);
    expect(wantedDates({ dateFrom: '2027-03-11', dateTo: '2027-03-13' })).toMatch(/Thu.*11 – Sat.*13/);
  });
});
