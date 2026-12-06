import { apiGet } from '@/services/api-client';

import { liveActivityService } from '../live';

jest.mock('@/services/api-client', () => ({ apiGet: jest.fn() }));
jest.mock('@/config', () => ({ config: { apiUrl: 'http://192.168.1.68:8000/' } }));

const get = jest.mocked(apiGet);
const fromServer = {
  id: 'google:G1',
  placeId: 'kyoto',
  name: 'Kinkaku-ji',
  imageUrl: '/activities/photos/places/G1/photos/P1',
};

beforeEach(() => get.mockReset());

it('lists things to do, with photos served by the server', async () => {
  get.mockResolvedValue([fromServer, { ...fromServer, id: 'google:G2', imageUrl: undefined }]);
  const [first, second] = await liveActivityService.list('kyoto');
  expect(get).toHaveBeenCalledWith('/places/kyoto/activities');
  expect(first.image).toEqual({
    uri: 'http://192.168.1.68:8000/activities/photos/places/G1/photos/P1',
  });
  expect(first).not.toHaveProperty('imageUrl');
  expect(second.image).toBeUndefined();
});

it('looks up several at once, and never asks for none', async () => {
  get.mockResolvedValue([fromServer]);
  await liveActivityService.getMany(['google:G1', 'belem']);
  expect(get).toHaveBeenCalledWith('/activities', { ids: 'google:G1,belem' });
  get.mockClear();
  await expect(liveActivityService.getMany([])).resolves.toEqual([]);
  expect(get).not.toHaveBeenCalled();
});

it('opens one by id, sending the id back as it is', async () => {
  get.mockResolvedValue({ ...fromServer, nearby: [] });
  const detail = await liveActivityService.detail('google:G1');
  expect(get).toHaveBeenCalledWith('/activities/google%3AG1');
  expect(detail.image).toEqual({
    uri: 'http://192.168.1.68:8000/activities/photos/places/G1/photos/P1',
  });
});
