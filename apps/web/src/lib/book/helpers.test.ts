import type { PublicBusiness } from '@appointly/shared';
import { describe, expect, it } from 'vitest';

import { dayLabel, nextDays, offerStart, priceLabel, serviceGroups, staffFor, whenLabel } from './helpers';

type Service = PublicBusiness['services'][number];
type Staff = PublicBusiness['staff'][number];
const svc = (id: string, category: string | null): Service => ({
  id,
  name: id,
  description: null,
  durationMins: 30,
  price: null,
  currency: 'CAD',
  category,
  icon: null,
});
const person = (id: string, serviceIds: string[]): Staff => ({
  id,
  displayName: id,
  role: null,
  bio: null,
  photoUrl: null,
  serviceIds,
});

describe('booking page helpers', () => {
  const staff = [person('devon', ['cut', 'beard']), person('aisha', ['cut'])];

  it('opens a waitlist offer link on its service and day, and ignores links that no longer fit', () => {
    const pub = { staff } as PublicBusiness;
    const today = '2027-03-10';
    expect(offerStart(pub, { service: 'beard', date: '2027-03-12', staff: 'devon' }, today)).toEqual({
      serviceId: 'beard',
      staffId: 'devon',
      date: '2027-03-12',
    });
    expect(
      offerStart(pub, { service: 'beard', date: '2027-03-12', staff: 'aisha' }, today)?.staffId,
    ).toBeNull();
    expect(offerStart(pub, { service: 'gone', date: '2027-03-12' }, today)).toBeNull();
    expect(offerStart(pub, { service: 'cut', date: '2027-03-09' }, today)).toBeNull();
    expect(offerStart(pub, { service: 'cut', date: 'soon' }, today)).toBeNull();
    expect(offerStart(pub, {}, today)).toBeNull();
  });

  it('lists who offers a service', () => {
    expect(staffFor(staff, 'cut').map((s) => s.id)).toEqual(['devon', 'aisha']);
    expect(staffFor(staff, 'beard').map((s) => s.id)).toEqual(['devon']);
    expect(staffFor(staff, undefined)).toEqual([]);
  });

  it('groups bookable services by category, uncategorised first, hiding ones nobody offers', () => {
    const groups = serviceGroups(
      [svc('cut', 'Hair'), svc('beard', null), svc('colour', 'Hair'), svc('kids', 'Hair')],
      [...staff, person('marcus', ['kids'])],
    );
    expect(groups.map(([k, list]) => [k, list.map((s) => s.id)])).toEqual([
      [null, ['beard']],
      ['Hair', ['cut', 'kids']],
    ]);
  });

  it('lists consecutive dates across a month end', () => {
    expect(nextDays('2027-02-27', 4)).toEqual(['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']);
    expect(nextDays('2027-03-01')).toHaveLength(14);
  });

  it('formats calendar dates without shifting the day', () => {
    expect(dayLabel('2027-03-11', 'en')).toMatch(/Thu.*Mar.*11/);
    expect(dayLabel('2027-03-11', 'en', true)).toMatch(/Thursday.*March 11.*2027/);
  });

  it('shows an instant on the business clock', () => {
    // 15:00Z is 10:00 in Toronto before DST starts (March 14, 2027).
    expect(whenLabel('2027-03-11T15:00:00Z', 'America/Toronto', 'en')).toMatch(/March 11.*10:00/);
  });

  it('formats prices in the service currency', () => {
    expect(priceLabel(45, 'CAD', 'en')).toBe('$45.00');
    expect(priceLabel(null, 'CAD', 'en')).toBeNull();
  });
});
