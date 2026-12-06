import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { goBack, routes } from '@/navigation/routes';
import { useSession } from '@/state/session';

import {
  validateSignIn,
  validateSignUpForm,
  type FieldErrors,
  type SignUpFormValues,
} from './validation';

/** UC-01 Create Account, UC-02 Log In. */
export function useAuthForm(mode: 'sign-in' | 'sign-up') {
  const session = useSession();
  const [values, setValues] = useState<SignUpFormValues>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<FieldErrors<SignUpFormValues>>({});
  const [formError, setFormError] = useState<string>();
  const [success, setSuccess] = useState<{ message: string; authenticated: boolean }>();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  async function run(action: () => Promise<void>, returnOnSuccess = true) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFormError(undefined);
    try {
      await action();
      if (returnOnSuccess) goBack();
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Something went wrong. Try again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function submit() {
    const found =
      mode === 'sign-in'
        ? validateSignIn(values)
        : validateSignUpForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (mode === 'sign-in') {
      void run(() => session.signIn({ email: values.email.trim(), password: values.password }));
      return;
    }
    void run(async () => {
      const result = await session.signUp({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      setValues((current) => ({ ...current, password: '', confirmPassword: '' }));
      setSuccess({
        message: result.authenticated
          ? "Account created successfully. You're signed in."
          : "Account created successfully, but you aren't signed in yet.",
        authenticated: result.authenticated,
      });
    }, false);
  }

  return {
    values,
    errors,
    formError,
    success,
    busy,
    submit,
    setField: (field: keyof SignUpFormValues, value: string) =>
      setValues((current) => ({ ...current, [field]: value })),
    signInAsDemo: () => run(session.signInAsDemo),
    continueAsGuest: goBack,
    continueAfterSignUp: () =>
      success?.authenticated ? goBack() : router.replace(routes.signIn),
    // Replace, so going back never bounces between the two forms.
    switchTo: router.replace,
  };
}
