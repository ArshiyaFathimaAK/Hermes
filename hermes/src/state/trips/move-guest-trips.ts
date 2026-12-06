import { tripService } from '@/services/trips';
import { diffTrips } from '@/services/trips/changes';
import { guestTrips } from '@/services/trips/guest';

/**
 * After someone signs in or signs up, the trips they made as a guest move into their account:
 * added next to any trips it already has, never replacing them. Then the phone's copy is cleared.
 *
 * Never throws. If saving fails (no connection, say), the guest trips stay on the phone and the
 * next sign-in tries again; a trip that did arrive the first time isn't added twice.
 */
export async function moveGuestTripsTo(userId: string): Promise<void> {
  const guest = await guestTrips.load();
  if (guest.length === 0) return;
  try {
    const existing = await tripService.load(userId);
    const stored = new Set(existing.map((trip) => trip.id));
    const added = guest.filter((trip) => !stored.has(trip.id));
    if (added.length > 0) {
      await tripService.apply(userId, diffTrips(existing, [...existing, ...added]));
    }
    await guestTrips.clear();
  } catch {
    // Kept for the next try.
  }
}
