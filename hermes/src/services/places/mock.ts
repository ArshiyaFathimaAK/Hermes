import { samplePlaces } from '@/services/sample-data';

import { MIN_SEARCH_LENGTH, type PlaceService } from './contract';

export const mockPlaceService: PlaceService = {
  async search(query) {
    const q = query.trim().toLowerCase();
    return q.length >= MIN_SEARCH_LENGTH
      ? samplePlaces.filter((p) => p.name.toLowerCase().startsWith(q)).slice(0, 5) : [];
  },
  async get(placeId) {
    const place = samplePlaces.find((p) => p.id === placeId);
    if (!place) throw new Error('We could not find that place.');
    return place;
  },
  /**
   * Every sample place, A to Z: the places the demo covers, so people know what to try.
   * Real recent places (Supabase `recent_places`) replace this with the live service.
   */
  async recent() {
    return [...samplePlaces].sort((a, b) => a.name.localeCompare(b.name));
  },
};
