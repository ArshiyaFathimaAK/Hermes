/** App-wide switches. */
export const config = {
  /** Keep demo sign-in available only in the mock-service test suite. */
  demoSignIn: process.env.NODE_ENV === 'test',
  shareBaseUrl: 'hermes://shared/',
  /**
   * The Python server in /server. Set EXPO_PUBLIC_API_URL in .env.local (see .env.example).
   * Expo only fills this in when it is written exactly like this.
   */
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000',
  /** Both are safe to ship in the app. Set in .env (see .env.example). */
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabasePublishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
};
