import { useCallback } from 'react';

import type { DailyWeather } from '@/domain/weather';
import type { Trip, TripItem } from '@/domain/trip';
import { weatherService } from '@/services/weather';
import { eachDay } from '@/utils/dates';
import { useAsync } from '@/utils/use-async';

const NO_WEATHER = new Map<string, DailyWeather[]>();

/** Where most of a day's planned things are, if anything is planned that day. */
export function placeForDay(items: TripItem[], day: number): string | undefined {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.schedule?.day === day) counts.set(item.placeId, (counts.get(item.placeId) ?? 0) + 1);
  }
  let best: string | undefined;
  for (const [placeId, count] of counts) if (!best || count > counts.get(best)!) best = placeId;
  return best;
}

/**
 * Weather for each day of the trip, for the place you're in that day: where that day's things
 * are, else the place of the day before, else the trip's first place. One entry per day
 * (undefined where the weather isn't known).
 */
export function useTripWeather(trip: Trip): (DailyWeather | undefined)[] {
  const start = trip.dates?.start;
  const end = trip.dates?.end;
  // Text, not the array: an edit that keeps the same places must not fetch again.
  const placeKey = trip.placeIds.join(',');
  const weather = useAsync(
    useCallback(async () => {
      if (!start || !end || !placeKey) return NO_WEATHER;
      const placeIds = placeKey.split(',');
      // A place whose weather fails simply shows none; the others still do.
      const daily = await Promise.all(
        placeIds.map((placeId) => weatherService.daily(placeId, { start, end }).catch(() => [])),
      );
      return new Map(placeIds.map((placeId, index) => [placeId, daily[index]]));
    }, [start, end, placeKey]),
  );
  if (weather.status !== 'ready' || !trip.dates) return [];

  return weatherByDay(trip, weather.data);
}

function weatherByDay(trip: Trip, byPlace: Map<string, DailyWeather[]>) {
  const days = trip.dates ? eachDay(trip.dates) : [];
  const result: (DailyWeather | undefined)[] = [];
  let here = trip.placeIds[0];
  for (let day = 0; day < days.length; day++) {
    here = placeForDay(trip.items, day) ?? here;
    result.push(byPlace.get(here)?.find((entry) => entry.date === days[day]));
  }
  return result;
}
