import type { ActivityService } from './contract';
import { liveActivityService } from './live';

/** Live: needs the server running (see AGENTS.md at the repository root). Tests use mock.ts instead. */
export const activityService: ActivityService = liveActivityService;
