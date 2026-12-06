import { config } from '@/config';
import type { Activity, ActivityDetail } from '@/domain/activity';
import { apiGet } from '@/services/api-client';

import type { ActivityService } from './contract';

/** What the server sends: the photo is a path on the server, so the app never needs a key. */
type ServerActivity<T> = Omit<T, 'image'> & { imageUrl?: string };

const absolute = (path: string) =>
  /^https?:\/\//.test(path) ? path : `${config.apiUrl.replace(/\/$/, '')}${path}`;

function withImage<T extends Activity>({ imageUrl, ...activity }: ServerActivity<T>): T {
  return (imageUrl ? { ...activity, image: { uri: absolute(imageUrl) } } : activity) as T;
}

/** Things to do from Google Places through the server, or the samples when it has no key. */
export const liveActivityService: ActivityService = {
  list: async (placeId) =>
    (await apiGet<ServerActivity<Activity>[]>(`/places/${encodeURIComponent(placeId)}/activities`)).map(
      withImage,
    ),
  getMany: async (activityIds) =>
    activityIds.length === 0
      ? []
      : (await apiGet<ServerActivity<Activity>[]>('/activities', { ids: activityIds.join(',') })).map(
          withImage,
        ),
  detail: async (activityId) =>
    withImage(
      await apiGet<ServerActivity<ActivityDetail>>(`/activities/${encodeURIComponent(activityId)}`),
    ),
};
