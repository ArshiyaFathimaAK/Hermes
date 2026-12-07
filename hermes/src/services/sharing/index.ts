import type { SharingService } from './contract';
import { liveSharingService } from './live';

/** Swap the mock for the real implementation here. Nothing else needs to change. */
export const sharingService: SharingService = liveSharingService;
