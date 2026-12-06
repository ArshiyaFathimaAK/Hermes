/** Actions that can ask for an account. */
export type AccountAction = 'save-to-trip' | 'share-trip' | 'edit-profile';

/**
 * The ones that need one now. Searching, browsing, weather, dates and trips never do: a guest's
 * trips are kept on the phone and join their account when they sign in. Sharing needs the trip
 * stored in Supabase, and a profile needs an account.
 */
export const ACCOUNT_ACTIONS: readonly AccountAction[] = ['share-trip', 'edit-profile'];
