import { liveAuthService } from '../live';

const mockSignUp = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockGetSession = jest.fn();
const mockSignOut = jest.fn();
const mockGetUser = jest.fn();
const mockUpdateUser = jest.fn();
const mockOnAuthStateChange = jest.fn();

jest.mock('@/services/supabase', () => ({
  getSupabase: () => ({
    auth: {
      signUp: mockSignUp,
      signInWithPassword: mockSignInWithPassword,
      getSession: mockGetSession,
      signOut: mockSignOut,
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
      onAuthStateChange: mockOnAuthStateChange,
    },
  }),
  isSupabaseConfigured: true,
}));

beforeEach(() => {
  mockSignUp.mockReset();
  mockSignInWithPassword.mockReset();
  mockGetSession.mockReset();
  mockSignOut.mockReset();
  mockGetUser.mockReset();
  mockUpdateUser.mockReset();
  mockOnAuthStateChange.mockReset();
  mockOnAuthStateChange.mockImplementation(() => ({
    data: { subscription: { unsubscribe: jest.fn() } },
  }));
});

it('authenticates with the supplied email and password through Supabase', async () => {
  mockSignInWithPassword.mockResolvedValue({
    data: {
      user: {
        id: 'auth-user-id',
        email: 'alex@example.com',
        user_metadata: { name: 'Alex Traveler' },
      },
      session: { access_token: 'session-token' },
    },
    error: null,
  });

  await expect(
    liveAuthService.signIn({ email: 'alex@example.com', password: 'correct-password' }),
  ).resolves.toEqual({
    id: 'auth-user-id',
    name: 'Alex Traveler',
    email: 'alex@example.com',
  });
  expect(mockSignInWithPassword).toHaveBeenCalledWith({
    email: 'alex@example.com',
    password: 'correct-password',
  });
});

it.each(['wrong-password', 'nonexistent@example.com'])(
  'rejects invalid credentials for %s',
  async (credential) => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
    });

    await expect(
      liveAuthService.signIn({
        email: credential.includes('@') ? credential : 'alex@example.com',
        password: credential.includes('@') ? 'some-password' : credential,
      }),
    ).rejects.toThrow('Invalid email or password.');
  },
);

it('checks credentials instead of accepting an existing session', async () => {
  mockGetSession.mockResolvedValue({
    data: { session: { access_token: 'existing-session-token' } },
    error: null,
  });
  mockSignInWithPassword.mockResolvedValue({
    data: { user: null, session: null },
    error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
  });

  await expect(
    liveAuthService.signIn({ email: 'alex@example.com', password: 'wrong-password' }),
  ).rejects.toThrow('Invalid email or password.');

  expect(mockSignInWithPassword).toHaveBeenCalledWith({
    email: 'alex@example.com',
    password: 'wrong-password',
  });
  expect(mockGetSession).not.toHaveBeenCalled();
});

it('clears an existing Supabase session on sign-out', async () => {
  mockGetSession.mockResolvedValue({
    data: { session: { access_token: 'existing-session-token' } },
    error: null,
  });
  mockSignOut.mockResolvedValue({ error: null });

  await liveAuthService.signOut();

  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it('re-authenticates with the current password before updating it', async () => {
  const user = {
    id: 'auth-user-id',
    email: 'alex@example.com',
    user_metadata: { name: 'Alex Traveler' },
  };
  mockGetUser.mockResolvedValue({ data: { user }, error: null });
  mockSignInWithPassword.mockResolvedValue({
    data: { user, session: { access_token: 'session-token' } },
    error: null,
  });
  mockUpdateUser.mockResolvedValue({ data: { user }, error: null });

  await liveAuthService.changePassword('current-password', 'new-password-1');

  expect(mockSignInWithPassword).toHaveBeenCalledWith({
    email: 'alex@example.com',
    password: 'current-password',
  });
  expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'new-password-1' });
});

it('does not update the password when current-password re-authentication fails', async () => {
  mockGetUser.mockResolvedValue({
    data: {
      user: {
        id: 'auth-user-id',
        email: 'alex@example.com',
        user_metadata: { name: 'Alex Traveler' },
      },
    },
    error: null,
  });
  mockSignInWithPassword.mockResolvedValue({
    data: { user: null, session: null },
    error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
  });

  await expect(
    liveAuthService.changePassword('incorrect-current-password', 'new-password-1'),
  ).rejects.toThrow('Your current password is incorrect.');
  expect(mockUpdateUser).not.toHaveBeenCalled();
});

it('registers with Supabase and passes the name as user metadata', async () => {
  mockSignUp.mockResolvedValue({
    data: {
      user: {
        id: 'auth-user-id',
        email: 'alex@example.com',
        user_metadata: { name: 'Alex Traveler' },
      },
      session: { access_token: 'session-token' },
    },
    error: null,
  });

  const result = await liveAuthService.signUp({
    name: 'Alex Traveler',
    email: 'alex@example.com',
    password: 'secure-pass-1',
  });

  expect(mockSignUp).toHaveBeenCalledWith({
    email: 'alex@example.com',
    password: 'secure-pass-1',
    options: { data: { name: 'Alex Traveler' } },
  });
  expect(result).toEqual({
    user: { id: 'auth-user-id', name: 'Alex Traveler', email: 'alex@example.com' },
    authenticated: true,
  });
});

it('returns a useful message when Supabase rejects a duplicate account', async () => {
  mockSignUp.mockResolvedValue({
    data: { user: null, session: null },
    error: {
      code: 'user_already_exists',
      message: 'User already registered',
    },
  });

  await expect(
    liveAuthService.signUp({
      name: 'Alex Traveler',
      email: 'alex@example.com',
      password: 'secure-pass-1',
    }),
  ).rejects.toThrow('An account with this email already exists. Try signing in.');
});

it('does not claim the user is signed in when Supabase returns no session', async () => {
  mockSignUp.mockResolvedValue({
    data: {
      user: {
        id: 'auth-user-id',
        email: 'alex@example.com',
        user_metadata: { name: 'Alex Traveler' },
      },
      session: null,
    },
    error: null,
  });

  const result = await liveAuthService.signUp({
    name: 'Alex Traveler',
    email: 'alex@example.com',
    password: 'secure-pass-1',
  });

  expect(result.authenticated).toBe(false);
});

it('ignores the initial empty session event but clears later sign-outs', () => {
  const unsubscribe = jest.fn();
  mockOnAuthStateChange.mockImplementation(() => ({
    data: { subscription: { unsubscribe } },
  }));
  const listener = jest.fn();

  const stop = liveAuthService.onUserChange(listener);
  const callback = mockOnAuthStateChange.mock.calls[0][0];
  callback('INITIAL_SESSION', null);
  expect(listener).not.toHaveBeenCalled();

  callback('SIGNED_OUT', null);
  expect(listener).toHaveBeenCalledWith(null);
  stop();
  expect(unsubscribe).toHaveBeenCalled();
});
