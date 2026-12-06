import { useRef, useState } from 'react';

import { authService } from '@/services/auth';

import { validateChangePassword, type ChangePasswordValues } from './change-password-validation';
import type { FieldErrors } from './validation';

export function useChangePassword() {
  const [values, setValues] = useState<ChangePasswordValues>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<FieldErrors<ChangePasswordValues>>({});
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  async function submit() {
    if (busyRef.current) return;
    const found = validateChangePassword(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    busyRef.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await authService.changePassword(values.currentPassword, values.newPassword);
      setValues({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSuccess(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong. Try again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return {
    values,
    errors,
    error,
    success,
    busy,
    setField: (field: keyof ChangePasswordValues, value: string) =>
      setValues((current) => ({ ...current, [field]: value })),
    submit,
  };
}
