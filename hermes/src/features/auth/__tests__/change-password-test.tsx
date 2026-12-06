import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { authService } from '@/services/auth';

const open = (initialUrl: string) => renderRouter('./src/app', { initialUrl });

afterEach(() => {
  jest.restoreAllMocks();
});

it('offers change-password from account settings for an authenticated user', async () => {
  jest.spyOn(authService, 'currentUser').mockResolvedValue({
    id: 'auth-user-id',
    name: 'Alex Traveler',
    email: 'alex@example.com',
  });
  await open('/account');
  await fireEvent.press(await screen.findByTestId('change-password'));

  expect(await screen.findByTestId('change-password-screen')).toBeTruthy();
});

it('changes a password after current/new/confirmation inputs are supplied', async () => {
  const changePassword = jest.spyOn(authService, 'changePassword').mockResolvedValue();
  await open('/change-password');

  await fireEvent.changeText(await screen.findByLabelText('Current password'), 'current-pass');
  await fireEvent.changeText(await screen.findByLabelText('New password'), 'new-password-1');
  await fireEvent.changeText(
    await screen.findByLabelText('Confirm new password'),
    'new-password-1',
  );
  await fireEvent.press(await screen.findByTestId('change-password-submit'));

  expect(changePassword).toHaveBeenCalledWith('current-pass', 'new-password-1');
  expect(await screen.findByText('Your password has been changed.')).toBeTruthy();
});

it('validates new password length and matching confirmation', async () => {
  const changePassword = jest.spyOn(authService, 'changePassword');
  await open('/change-password');

  await fireEvent.changeText(await screen.findByLabelText('Current password'), 'current-pass');
  await fireEvent.changeText(await screen.findByLabelText('New password'), 'short');
  await fireEvent.changeText(await screen.findByLabelText('Confirm new password'), 'different');
  await fireEvent.press(await screen.findByTestId('change-password-submit'));

  expect(await screen.findByText('Password must be at least 8 characters.')).toBeTruthy();
  expect(screen.getByText('Passwords do not match.')).toBeTruthy();
  expect(changePassword).not.toHaveBeenCalled();
});
