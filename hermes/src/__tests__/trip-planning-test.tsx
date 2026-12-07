import { fireEvent, screen, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { mockActivityService } from '@/services/activities/mock';

// Planning on the trip screen: things open their details like everywhere else, the calendar
// button plans them, and a trip with several places says which place each thing is in.
// The sample trip is Lisbon, with belem, lxf and market on day 1.

const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID));
const pressLabel = async (label: string | RegExp) =>
  fireEvent.press(await screen.findByLabelText(label));

async function openTrip() {
  await renderRouter('./src/app', { initialUrl: '/sign-in' });
  await press('demo-sign-in');
  await pressLabel(/^Trips/);
  await screen.findByTestId('plan-belem');
}

async function addKyoto() {
  await press('add-place');
  await press('pick-kyoto');
  await screen.findByTestId('trip-place-kyoto');
}

it('opens a planned thing’s details when it is tapped', async () => {
  await openTrip();
  await press('plan-belem');
  expect(await screen.findByTestId('activity-screen')).toBeTruthy();
  expect(screen).toHavePathname('/activity/belem');
});

it('plans a thing from its calendar button, with its details a tap away', async () => {
  await openTrip();
  await press('plan-belem-plan');
  expect(await screen.findByText('Time of day')).toBeTruthy();
  await fireEvent.press(screen.getByText('See details'));
  expect(await screen.findByTestId('activity-screen')).toBeTruthy();
});

it('goes straight to the one place when adding things to a one-place trip', async () => {
  await openTrip();
  await pressLabel('Add things to do in Lisbon');
  expect(screen).toHavePathname('/place/lisbon');
});

it('asks which place when adding things to a trip with several', async () => {
  await openTrip();
  await addKyoto();
  await pressLabel('Add things to do');
  expect(await screen.findByTestId('add-things-lisbon')).toBeTruthy();
  await press('add-things-kyoto');
  expect(screen).toHavePathname('/place/kyoto');
});

it('says which place each thing is in when the trip has several', async () => {
  await openTrip();
  expect(screen.queryByText(/· Lisbon/)).toBeNull();
  await addKyoto();
  expect(await screen.findAllByText(/· Lisbon/)).not.toHaveLength(0);
});

it('opens details from the trip even when the answer leaves out its place', async () => {
  // As the live server did after a restart: the trip still knows the place.
  const real = mockActivityService.detail;
  const detail = jest
    .spyOn(mockActivityService, 'detail')
    .mockImplementation(async (id) => ({ ...(await real(id)), placeId: '' }));
  await openTrip();
  await press('plan-belem');
  expect(await screen.findByTestId('activity-screen')).toBeTruthy();
  expect(await screen.findByText('Saved to Lisbon trip')).toBeTruthy();
  expect(screen.queryByTestId('error-state')).toBeNull();
  detail.mockRestore();
});

it('sends just the link when sharing, so it pastes cleanly', async () => {
  const { Share } = jest.requireActual<typeof import('react-native')>('react-native');
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await openTrip();
  await press('share-trip');
  await fireEvent.press(await screen.findByText('Send link'));
  expect(share).toHaveBeenCalledWith({ title: 'Lisbon', message: 'hermes://shared/demo-trip-lisbon' });
  share.mockRestore();
});

it('opens a thing’s details from a shared trip', async () => {
  await openTrip();
  await press('share-trip');
  await press('preview-share');
  const shared = within(await screen.findByTestId('shared-trip-screen'));
  await fireEvent.press(await shared.findByTestId('plan-belem'));
  expect(await screen.findByTestId('activity-screen')).toBeTruthy();
  expect(screen).toHavePathname('/activity/belem');
});

it('renames a trip from the pencil beside its name', async () => {
  await openTrip();
  await press('rename-trip');
  const field = await screen.findByTestId('trip-name-field');
  await fireEvent.changeText(field, '  Lisbon with friends ');
  await press('save-trip-name');
  expect(await screen.findByRole('header', { name: 'Lisbon with friends' })).toBeTruthy();
});

it('keeps the old name when the new one is empty', async () => {
  await openTrip();
  await press('rename-trip');
  await fireEvent.changeText(await screen.findByTestId('trip-name-field'), '   ');
  expect(screen.getByTestId('save-trip-name')).toBeDisabled();
});
