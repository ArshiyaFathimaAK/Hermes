import { useCallback } from 'react';

import type { ActivityDetail } from '@/domain/activity';
import type { Place } from '@/domain/place';
import { activityService } from '@/services/activities';
import { placeService } from '@/services/places';
import { useAccountGate } from '@/state/session';
import { useTrips } from '@/state/trips';
import { useAsync } from '@/utils/use-async';

/** UC-06 View Destination details. */
export function useActivity(activityId: string) {
  const { trips, isSaved, toggleActivity, datesForPlace, tripForPlace } = useTrips();
  const gate = useAccountGate();
  // Opened from a trip, the trip knows the place even if the server's answer doesn't say.
  const tripPlaceId = trips
    .flatMap((trip) => trip.items)
    .find((item) => item.activityId === activityId)?.placeId;

  const state = useAsync(
    useCallback(async (): Promise<{ activity: ActivityDetail; place?: Place }> => {
      const found = await activityService.detail(activityId);
      const placeId = found.placeId || tripPlaceId;
      const activity = placeId ? { ...found, placeId } : found;
      // The details still show when the place can't be found: only weather and saving need it.
      const place = placeId ? await placeService.get(placeId).catch(() => undefined) : undefined;
      return { activity, place };
    }, [activityId, tripPlaceId]),
  );
  const place = state.status === 'ready' ? state.data.place : undefined;

  return {
    state,
    place,
    saved: place !== undefined && isSaved(place.id, activityId),
    tripName: place && tripForPlace(place.id)?.name,
    dates: place && datesForPlace(place.id),
    toggleSaved: () => {
      if (place) gate('save-to-trip', () => toggleActivity(place, activityId));
    },
  };
}
