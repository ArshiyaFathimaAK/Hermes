import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Trip } from '@/domain/trip';

/** Kept on the phone, never sent anywhere until the guest signs in. */
const KEY = 'hermes:guest-trips:v1';

/**
 * Trips made without an account, stored on this device so they survive closing the app.
 * On sign-in they move into the account (state/trips/move-guest-trips.ts) and are cleared here.
 */
export const guestTrips = {
  async load(): Promise<Trip[]> {
    try {
      const saved = await AsyncStorage.getItem(KEY);
      const trips: unknown = saved ? JSON.parse(saved) : [];
      return Array.isArray(trips) ? (trips as Trip[]) : [];
    } catch {
      // Unreadable storage shouldn't stop anyone using the app: start empty.
      return [];
    }
  },
  async save(trips: Trip[]): Promise<void> {
    await AsyncStorage.setItem(KEY, JSON.stringify(trips));
  },
  async clear(): Promise<void> {
    await AsyncStorage.removeItem(KEY);
  },
};
