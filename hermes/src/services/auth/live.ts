import type { User as SupabaseUser } from '@supabase/supabase-js';

import type { User } from '@/domain/user';
import { getSupabase, isSupabaseConfigured } from '@/services/supabase';

import { mockAuthService } from './mock';
import type { AuthService } from './contract';

function toUser(user: SupabaseUser, fallbackName?: string): User {
  const metadataName = user.user_metadata.name;
  return {
    id: user.id,
    name:
      (typeof metadataName === 'string' && metadataName.trim()) ||
      fallbackName?.trim() ||
      user.email?.split('@')[0] ||
      'Traveler',
    email: user.email ?? '',
  };
}

function isInvalidCredentials(error: { code?: string | null; message: string }) {
  return (
    error.code === 'invalid_credentials' ||
    error.message.toLowerCase().includes('invalid login credentials')
  );
}

export const liveAuthService: AuthService = {
  ...mockAuthService,
  async signIn({ email, password }) {
    const { data, error } = await getSupabase().auth.signInWithPassword({ email, password });
    if (error) {
      if (isInvalidCredentials(error)) throw new Error('Invalid email or password.');
      throw new Error(error.message);
    }
    if (!data.user || !data.session) throw new Error('Invalid email or password.');
    return toUser(data.user);
  },
  async signUp({ name, email, password }) {
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) {
      if (
        error.code === 'user_already_exists' ||
        error.message.toLowerCase().includes('already registered')
      ) {
        throw new Error('An account with this email already exists. Try signing in.');
      }
      throw new Error(error.message);
    }
    if (!data.user) throw new Error("We couldn't create your account. Try again.");
    return {
      user: toUser(data.user, name),
      authenticated: data.session !== null,
    };
  },
  async changePassword(currentPassword, newPassword) {
    const supabase = getSupabase();
    const { data: current, error: currentError } = await supabase.auth.getUser();
    if (currentError) throw new Error(currentError.message);
    if (!current.user?.email) throw new Error('Sign in again before changing your password.');

    const { data: reauthenticated, error: reauthenticationError } =
      await supabase.auth.signInWithPassword({
        email: current.user.email,
        password: currentPassword,
      });
    if (reauthenticationError) {
      if (isInvalidCredentials(reauthenticationError)) {
        throw new Error('Your current password is incorrect.');
      }
      throw new Error(reauthenticationError.message);
    }
    if (
      !reauthenticated.user ||
      !reauthenticated.session ||
      reauthenticated.user.id !== current.user.id
    ) {
      throw new Error('Your current password is incorrect.');
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },
  async signOut() {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabase();
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw new Error(sessionError.message);
    if (!data.session) {
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },
  async currentUser() {
    if (!isSupabaseConfigured) return null;
    const { data, error } = await getSupabase().auth.getSession();
    if (error) throw new Error(error.message);
    return data.session ? toUser(data.session.user) : null;
  },
  onUserChange(listener) {
    if (!isSupabaseConfigured) return () => {};
    const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
      if (session) listener(toUser(session.user));
      else if (_event !== 'INITIAL_SESSION') listener(null);
    });
    return () => data.subscription.unsubscribe();
  },
};
