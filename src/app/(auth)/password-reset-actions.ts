'use server';

import { redirect } from 'next/navigation';
import {
  requestPasswordReset,
  resetPassword,
  shouldShowDevResetLink,
} from '@/lib/auth/password-reset';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function requestPasswordResetAction(form: FormData): Promise<void> {
  const email = formValue(form, 'email').toLowerCase();
  let destination = '/forgot-password';

  try {
    if (!EMAIL_PATTERN.test(email)) throw new Error('Enter a valid email address.');
    const result = await requestPasswordReset(email);
    const params = new URLSearchParams({ email });
    if (result.path && shouldShowDevResetLink()) params.set('link', result.path);
    destination = `/forgot-password?${params.toString()}`;
  } catch (error) {
    return await fail('/forgot-password', error);
  }

  redirect(destination);
}

export async function resetPasswordAction(form: FormData): Promise<void> {
  const token = formValue(form, 'token');
  const password = formValue(form, 'password');
  const confirmPassword = formValue(form, 'confirmPassword');

  try {
    if (password !== confirmPassword) throw new Error('The passwords do not match.');
    await resetPassword(token, password);
  } catch (error) {
    return await fail(`/reset-password/${token}`, error);
  }

  return await succeed('/sign-in', 'Password reset. Sign in with your new password.');
}
