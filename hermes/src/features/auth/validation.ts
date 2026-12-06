import type { SignInInput, SignUpInput } from '@/services/auth/contract';

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export interface SignUpFormValues extends SignUpInput {
  confirmPassword: string;
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateSignIn({ email, password }: SignInInput): FieldErrors<SignInInput> {
  const errors: FieldErrors<SignInInput> = {};
  if (!email.trim()) errors.email = 'This field is required.';
  if (!password) errors.password = 'This field is required.';
  return errors;
}

export function validateSignUp(input: SignUpInput): FieldErrors<SignUpFormValues> {
  const errors: FieldErrors<SignUpFormValues> = {};
  const email = input.email.trim();
  if (!email) errors.email = 'Email is required.';
  else if (!isValidEmail(email)) errors.email = 'Enter a valid email address.';
  if (!input.password) errors.password = 'Password is required.';
  else if (input.password.length < 8) errors.password = 'Password must be at least 8 characters.';
  if (!input.name.trim()) errors.name = 'This field is required.';
  return errors;
}

export function validateSignUpForm(input: SignUpFormValues): FieldErrors<SignUpFormValues> {
  const errors = validateSignUp(input);
  if (!input.confirmPassword) errors.confirmPassword = 'Please confirm your password.';
  else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return errors;
}
