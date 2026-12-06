import type { FieldErrors } from './validation';

export interface ChangePasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export function validateChangePassword(
  values: ChangePasswordValues,
): FieldErrors<ChangePasswordValues> {
  const errors: FieldErrors<ChangePasswordValues> = {};
  if (!values.currentPassword) errors.currentPassword = 'Current password is required.';
  if (!values.newPassword) errors.newPassword = 'New password is required.';
  else if (values.newPassword.length < 8) {
    errors.newPassword = 'Password must be at least 8 characters.';
  }
  if (!values.confirmPassword) errors.confirmPassword = 'Please confirm your new password.';
  else if (values.newPassword !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return errors;
}
