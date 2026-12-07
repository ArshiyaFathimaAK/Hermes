import { Platform } from 'react-native';

import { config } from '@/config';
import type { Json } from '@/services/database.types';
import { getSupabase, must } from '@/services/supabase';

import type { SharedTrip, SharingService } from './contract';

const NOT_FOUND = 'This share link is not valid. It may have been turned off.';

/**
 * Opens the shared trip in whatever is showing the app: the web page's own address on the web
 * (so a link works in any browser), the app's scheme on a phone.
 */
export function shareUrl(token: string) {
  const base =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? `${window.location.origin}/shared/`
      : config.shareBaseUrl;
  return `${base}${token}`;
}

/**
 * `get_shared_trip` already answers in the shape of SharedTrip (see its migration). This only
 * checks the answer is a trip at all, so a broken one shows an error instead of a crash.
 */
export function sharedTripFromJson(json: Json): SharedTrip {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) throw new Error(NOT_FOUND);
  const trip = json as unknown as SharedTrip;
  if (typeof trip.name !== 'string' || !Array.isArray(trip.placeIds) || !Array.isArray(trip.items)) {
    throw new Error(NOT_FOUND);
  }
  return { ...trip, dates: trip.dates ?? undefined, stayIds: trip.stayIds ?? {} };
}

/** UC-12 Share Trip. One link per trip, kept in Supabase; anyone with it can view, no account. */
export const liveSharingService: SharingService = {
  async createLink(trip) {
    const db = getSupabase();
    const failed = 'We could not make a share link. Try again.';
    // Row level security only shows the signed-in person's own trips' links.
    const existing = must(
      await db.from('share_links').select('token').eq('trip_id', trip.id).maybeSingle(),
      failed,
    );
    const made =
      existing ??
      must(
        await db.from('share_links').insert({ trip_id: trip.id }).select('token').single(),
        failed,
      );
    if (!made) throw new Error(failed);
    const { token } = made;
    return { token, url: shareUrl(token) };
  },
  async view(token) {
    const json = must(
      await getSupabase().rpc('get_shared_trip', { share_token: token }),
      "We couldn't open this trip. Check your connection and try again.",
    );
    if (json === null) throw new Error(NOT_FOUND);
    return sharedTripFromJson(json);
  },
};
