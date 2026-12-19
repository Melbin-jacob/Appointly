import { describe, expect, it } from 'vitest';

import { serviceMeta, serviceStaffText } from './services';

describe('serviceMeta', () => {
  it('shows duration only when there is no buffer or price', () => {
    expect(serviceMeta({ durationMins: 30, bufferMins: 0, price: null, currency: 'CAD' })).toBe('30 min');
  });
  it('adds clean-up and a currency price', () => {
    expect(serviceMeta({ durationMins: 45, bufferMins: 10, price: 35, currency: 'CAD' })).toBe(
      '45 min · +10 min clean-up · $35.00',
    );
  });
});

describe('serviceStaffText', () => {
  const team = [
    { id: 'a', displayName: 'Devon K.' },
    { id: 'b', displayName: 'Aisha M.' },
  ];
  it('says any team member for "any"', () => {
    expect(serviceStaffText({ staffMode: 'any', staffIds: ['a'] }, team)).toBe('Any team member');
  });
  it('lists assigned active members by id and skips removed ones', () => {
    expect(serviceStaffText({ staffMode: 'selected', staffIds: ['b', 'gone'] }, team)).toBe('Aisha M.');
    expect(serviceStaffText({ staffMode: 'selected', staffIds: ['gone'] }, team)).toBe('Nobody assigned');
  });
});
