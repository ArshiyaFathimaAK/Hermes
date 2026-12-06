import type { TripService } from './contract';
import { liveTripService } from './live';

/** Live: trips are stored in Supabase for the signed-in person. Tests use mock.ts instead. */
export const tripService: TripService = liveTripService;
