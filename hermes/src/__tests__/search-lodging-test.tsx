import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { mockStayService } from '@/services/stays/mock';
import { addDays, today } from '@/utils/dates';

// UC-06 Search for Lodging: stays are asked for with the trip's dates, and a live stay that
// lacks some details shows what it has and hides the rest.

const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID));

afterEach(() => jest.restoreAllMocks());

async function openStaysForTheWeekend() {
  await renderRouter('./src/app', { initialUrl: '/place/lisbon?view=stays' });
  await press('dates-chip');
  await fireEvent.press(await screen.findByLabelText('This weekend'));
  await press('save-dates');
}

it('asks for stays with the dates picked', async () => {
  const list = jest.spyOn(mockStayService, 'list');
  await openStaysForTheWeekend();
  expect(await screen.findByTestId('stay-river')).toBeTruthy();
  const calls = list.mock.calls.filter(([, dates]) => dates);
  expect(calls).toHaveLength(1);
  const [placeId, dates] = calls[0];
  expect(placeId).toBe('lisbon');
  expect(dates!.start < dates!.end).toBe(true);
});

it('does not ask for stays before there are dates', async () => {
  const list = jest.spyOn(mockStayService, 'list');
  await renderRouter('./src/app', { initialUrl: '/place/lisbon?view=stays' });
  expect(await screen.findByTestId('stays-need-dates')).toBeTruthy();
  expect(list).not.toHaveBeenCalled();
});

it('hides what a stay does not have', async () => {
  jest
    .spyOn(mockStayService, 'list')
    .mockResolvedValue([{ id: 'liteapi:bare', name: 'Bare Hotel', nightly: 100 }]);
  await openStaysForTheWeekend();
  expect(await screen.findByText('Bare Hotel')).toBeTruthy();
  expect(screen.getByText('$200')).toBeTruthy();
  expect(screen.queryByText(/reviews/)).toBeNull();
  expect(screen.queryByText(/undefined/)).toBeNull();
  expect(screen.queryByText(/Free cancellation/)).toBeNull();
});

it("shows each stay's photo in the list, and a plain tile when it has none", async () => {
  const photo = 'https://static.cupid.travel/hotels/thumbnail/1.jpg';
  jest.spyOn(mockStayService, 'list').mockResolvedValue([
    { id: 'liteapi:a', name: 'Photo Hotel', nightly: 100, photo },
    { id: 'liteapi:b', name: 'Plain Hotel', nightly: 90 },
  ]);
  await openStaysForTheWeekend();
  await screen.findByText('Photo Hotel');
  // A photo is labeled with the stay's name; the row itself is "<name>, details".
  expect(screen.getByLabelText('Photo Hotel')).toBeTruthy();
  expect(screen.queryByLabelText('Plain Hotel')).toBeNull();
});

it('says where stays and prices come from', async () => {
  await openStaysForTheWeekend();
  expect(await screen.findByText(/come from LiteAPI, for two adults/)).toBeTruthy();
});

it('prices a one-day trip as that night', async () => {
  const list = jest.spyOn(mockStayService, 'list');
  const day = today(); // Always in the month the calendar opens on.
  await renderRouter('./src/app', { initialUrl: '/place/lisbon?view=stays' });
  await press('dates-chip');
  await press(`day-${day}`);
  await press('save-dates');
  expect(await screen.findByTestId('stay-river')).toBeTruthy();
  expect(screen.queryByTestId('stays-need-dates')).toBeNull();
  expect(screen.getByText(/^1 night/)).toBeTruthy();
  expect(list).toHaveBeenCalledWith('lisbon', { start: day, end: addDays(day, 1) });
});
