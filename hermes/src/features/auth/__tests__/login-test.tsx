import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { authService } from '@/services/auth';

const openSignIn = () => renderRouter('./src/app', { initialUrl: '/sign-in' });

afterEach(() => {
  jest.restoreAllMocks();
});

it('validates empty email and password without calling the auth service', async () => {
  const signIn = jest.spyOn(authService, 'signIn');
  await openSignIn();
  await fireEvent.press(await screen.findByTestId('auth-submit'));

  expect(await screen.findAllByText('This field is required.')).toHaveLength(2);
  expect(signIn).not.toHaveBeenCalled();
});

it('shows invalid credentials and stays on sign-in when a session already exists', async () => {
  jest.spyOn(authService, 'currentUser').mockResolvedValue({
    id: 'auth-user-id',
    name: 'Alex Traveler',
    email: 'alex@example.com',
  });
  const signIn = jest
    .spyOn(authService, 'signIn')
    .mockRejectedValue(new Error('Invalid email or password.'));
  await openSignIn();

  await fireEvent.changeText(await screen.findByLabelText('Email'), 'alex@example.com');
  await fireEvent.changeText(await screen.findByLabelText('Password'), 'incorrect-password');
  await fireEvent.press(await screen.findByTestId('auth-submit'));

  expect(await screen.findByText('Invalid email or password.')).toBeTruthy();
  expect(signIn).toHaveBeenCalledWith({
    email: 'alex@example.com',
    password: 'incorrect-password',
  });
  expect(screen).toHavePathname('/sign-in');
});
