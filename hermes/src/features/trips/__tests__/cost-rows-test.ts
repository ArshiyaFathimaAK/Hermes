import type { Trip } from '@/domain/trip';

import { costRows } from '../components/cost-card';

// UC-11: the cost card says what's missing instead of a misleading $0.

const trip = (extra: Partial<Trip> = {}): Trip => ({
  id: 't',
  name: 'Kyoto',
  placeIds: ['kyoto'],
  items: [
    { activityId: 'a', placeId: 'kyoto' },
    { activityId: 'b', placeId: 'kyoto' },
  ],
  stayIds: {},
  ...extra,
});
const dates = { start: '2027-01-12', end: '2027-01-14' };
const cost = { lodging: 0, activities: 0, total: 0, unpriced: 0 };

it('says when no stay is chosen, or it has no dates to be priced for', () => {
  expect(costRows(trip(), cost).lodging).toBe('None chosen');
  expect(costRows(trip({ stayIds: { kyoto: 's' } }), cost).lodging).toBe('Add dates');
  const priced = costRows(trip({ stayIds: { kyoto: 's' }, dates }), { ...cost, lodging: 382 });
  expect(priced.lodging).toBe('$382');
  expect(priced.note).toContain('priced for your dates, for two adults');
});

it('says when none of the things to do has a price', () => {
  expect(costRows(trip({ items: [] }), cost).activities).toBe('None saved');
  const none = costRows(trip(), { ...cost, unpriced: 2 });
  expect(none.activities).toBe('No prices listed');
  expect(none.note).toBe("2 things without a listed price aren't included.");
});

it('adds up the things that have a price, and says the rest are left out', () => {
  const some = costRows(trip(), { ...cost, activities: 60, total: 60, unpriced: 1 });
  expect(some.activities).toBe('$60');
  expect(some.note).toBe(
    "Things to do are per person, estimated from each place’s price level. 1 thing without a listed price isn't included.",
  );
});
