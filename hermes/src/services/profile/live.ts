import { getSupabase, mustChange } from '@/services/supabase';

import type { ProfileService } from './contract';
import { PROFILE_SELECT, userWithProfile } from './rows';

const FAILED = 'Your name could not be saved. Try again.';

/**
 * UC-03 on Supabase (`profiles`). Needs a real login (UC-01/02): row level security only lets
 * people change their own row.
 *
 * The sign-in (services/auth/live.ts) reads the name from the account's metadata, so that is
 * updated too: otherwise the old name would come back after a restart. Saving twice is harmless,
 * so a failure in either step can simply be tried again.
 */
export const liveProfileService: ProfileService = {
  async updateName(user, name) {
    const db = getSupabase();
    const [row] = mustChange(
      await db
        .from('profiles')
        .update({ display_name: name })
        .eq('id', user.id)
        .select(PROFILE_SELECT),
      FAILED,
    );
    const { error } = await db.auth.updateUser({ data: { name } });
    if (error) {
      if (__DEV__) console.warn('Supabase:', error.message);
      throw new Error(FAILED);
    }
    return userWithProfile(user, row);
  },
};
