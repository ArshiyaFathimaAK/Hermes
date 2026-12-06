import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { guestTrips } from '@/services/trips/guest';
import { mockTripService } from '@/services/trips/mock';
import { moveGuestTripsTo } from '@/state/trips/move-guest-trips';

// Trips without an account: a guest's trips are kept on the phone, and join their account
// when they sign in. Only sharing needs an account.

const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID));
const pressLabel = async (label: string | RegExp) =>
  fireEvent.press(await screen.findByLabelText(label));

afterEach(() => jest.restoreAllMocks());

async function saveAsGuestThenOpenTrips() {
  await renderRouter('./src/app', { initialUrl: '/place/kyoto' });
  await press('save-fushimi-inari');
  await pressLabel(/^Trips/);
}

it('lets a guest start a trip and keeps it on the phone', async () => {
  await saveAsGuestThenOpenTrips();
  expect(await screen.findByTestId('trips-screen')).toBeTruthy();
  expect(await screen.findByRole('header', { name: 'Kyoto' })).toBeTruthy();
  // No prompt to sign in: that's on the Account tab for anyone who wants it.
  expect(screen.queryByText(/Sign in/)).toBeNull();
  const [trip] = await guestTrips.load();
  expect(trip.placeIds).toEqual(['kyoto']);
  expect(trip.items.map((item) => item.activityId)).toEqual(['fushimi-inari']);
});

it("keeps a guest's trips after the app restarts", async () => {
  await saveAsGuestThenOpenTrips();
  await screen.findByRole('header', { name: 'Kyoto' });
  await renderRouter('./src/app', { initialUrl: '/trips' });
  expect(await screen.findByRole('header', { name: 'Kyoto' })).toBeTruthy();
});

it('offers a new trip, not sign-in, to a guest without trips', async () => {
  await renderRouter('./src/app', { initialUrl: '/trips' });
  expect(await screen.findByTestId('guest-trips')).toBeTruthy();
  expect(screen.getByText('New trip')).toBeTruthy();
});

it('moves the trips into the account on sign-in, next to the ones it has', async () => {
  await saveAsGuestThenOpenTrips();
  await screen.findByRole('header', { name: 'Kyoto' });
  await pressLabel(/^Account/);
  await press('open-sign-in');
  await press('demo-sign-in');

  const stored = await mockTripService.load('demo-user');
  expect(stored.map((trip) => trip.name).sort()).toEqual(['Kyoto', 'Lisbon']);
  expect(stored.find((trip) => trip.name === 'Kyoto')!.items[0].activityId).toBe('fushimi-inari');
  expect(await guestTrips.load()).toEqual([]);
});

it('still asks a guest to sign in before sharing', async () => {
  await saveAsGuestThenOpenTrips();
  await press('share-trip');
  expect(await screen.findByTestId('sign-in-screen')).toBeTruthy();
});

describe('moving guest trips', () => {
  const kyotoTrip = {
    id: 'trip-guest',
    name: 'Kyoto',
    placeIds: ['kyoto'],
    items: [{ activityId: 'fushimi-inari', placeId: 'kyoto' }],
    stayIds: {},
  };

  it('keeps them on the phone when saving fails, to try again later', async () => {
    await guestTrips.save([kyotoTrip]);
    jest.spyOn(mockTripService, 'apply').mockRejectedValueOnce(new Error('offline'));
    await moveGuestTripsTo('demo-user');
    expect(await guestTrips.load()).toEqual([kyotoTrip]);
  });

  it('never adds the same trip twice', async () => {
    await guestTrips.save([kyotoTrip]);
    await moveGuestTripsTo('demo-user');
    await guestTrips.save([kyotoTrip]); // As if clearing the phone had failed.
    await moveGuestTripsTo('demo-user');
    const stored = await mockTripService.load('demo-user');
    expect(stored.filter((trip) => trip.id === 'trip-guest')).toHaveLength(1);
  });

  it('does nothing without guest trips', async () => {
    const apply = jest.spyOn(mockTripService, 'apply');
    await moveGuestTripsTo('demo-user');
    expect(apply).not.toHaveBeenCalled();
  });
});
