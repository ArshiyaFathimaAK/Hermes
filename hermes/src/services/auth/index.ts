import type { AuthService } from './contract';
import { liveAuthService } from './live';

/** Registration and session restoration use Supabase; the existing sign-in remains unchanged. */
export const authService: AuthService = liveAuthService;
