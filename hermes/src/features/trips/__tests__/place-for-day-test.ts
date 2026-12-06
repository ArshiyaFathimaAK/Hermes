import type { TripItem } from '@/domain/trip';

import { placeForDay } from '../use-trip-weather';

// Each day's weather is for the place you're in that day.

describe('which place a day is in', () => {
  const item = (placeId: string, day?: number): TripItem => ({
    activityId: `${placeId}-${day}`,
    placeId,
    schedule: day === undefined ? undefined : { day, slot: 'morning' },
  });

  it('is where most of that day’s things are', () => {
    const items = [item('lisbon', 0), item('kyoto', 1), item('kyoto', 1), item('lisbon', 1)];
    expect(placeForDay(items, 0)).toBe('lisbon');
    expect(placeForDay(items, 1)).toBe('kyoto');
  });

  it('is unknown for a day with nothing planned', () => {
    expect(placeForDay([item('lisbon', 0), item('kyoto')], 2)).toBeUndefined();
  });
});
