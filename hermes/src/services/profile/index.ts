import type { ProfileService } from './contract';
import { liveProfileService } from './live';

/** Live: saves to Supabase for the signed-in person. Tests use mock.ts instead. */
export const profileService: ProfileService = liveProfileService;
