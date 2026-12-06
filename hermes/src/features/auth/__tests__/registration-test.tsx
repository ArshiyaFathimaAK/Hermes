import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { authService } from '@/services/auth';

const openSignUp = () => renderRouter('./src/app', { initialUrl: '/sign-up' });

it('shows validation errors and does not submit invalid registration details', async () => {
  const signUp = jest.spyOn(authService, 'signUp');
  await openSignUp();

  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Alex');
  await fireEvent.changeText(await screen.findByLabelText('Email'), 'not-an-email');
  await fireEvent.changeText(await screen.findByLabelText('Password'), 'short');
  await fireEvent.changeText(await screen.findByLabelText('Confirm password'), 'different');
  await fireEvent.press(await screen.findByTestId('auth-submit'));

  expect(await screen.findByText('Enter a valid email address.')).toBeTruthy();
  expect(screen.getByText('Password must be at least 8 characters.')).toBeTruthy();
  expect(screen.getByText('Passwords do not match.')).toBeTruthy();
  expect(signUp).not.toHaveBeenCalled();
});

it('requires email, password, and password confirmation', async () => {
  const signUp = jest.spyOn(authService, 'signUp');
  await openSignUp();
  await fireEvent.press(await screen.findByTestId('auth-submit'));

  expect(await screen.findByText('Email is required.')).toBeTruthy();
  expect(screen.getByText('Password is required.')).toBeTruthy();
  expect(screen.getByText('Please confirm your password.')).toBeTruthy();
  expect(signUp).not.toHaveBeenCalled();
});

it('creates an account once, then shows success and a continue action', async () => {
  const signUp = jest.spyOn(authService, 'signUp').mockResolvedValue({
    user: { id: 'new-user', name: 'Alex Traveler', email: 'alex@example.com' },
    authenticated: true,
  });
  await openSignUp();

  await fireEvent.changeText(await screen.findByLabelText('Name'), ' Alex Traveler ');
  await fireEvent.changeText(await screen.findByLabelText('Email'), ' alex@example.com ');
  await fireEvent.changeText(await screen.findByLabelText('Password'), 'secure-pass-1');
  await fireEvent.changeText(await screen.findByLabelText('Confirm password'), 'secure-pass-1');
  const submit = await screen.findByTestId('auth-submit');
  await Promise.all([fireEvent.press(submit), fireEvent.press(submit)]);

  expect(signUp).toHaveBeenCalledTimes(1);
  expect(signUp).toHaveBeenCalledWith({
    name: 'Alex Traveler',
    email: 'alex@example.com',
    password: 'secure-pass-1',
  });
  expect(await screen.findByText("Account created successfully. You're signed in.")).toBeTruthy();
  expect(await screen.findByTestId('registration-continue')).toBeTruthy();
});
