'use server';

import { revalidatePath } from 'next/cache';
import { getActingUser } from '@/lib/auth/session';
import { updateAccountProfile } from '@/lib/auth/account';
import { requestEmailChange, shouldShowDevEmailChangeLink } from '@/lib/auth/email-change';
import { sendVerificationEmail, shouldShowDevVerificationLink } from '@/lib/auth/verification';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function updateAccountAction(form: FormData): Promise<void> {
  const session = await getActingUser();
  if (!session) {
    return await fail('/sign-in', new Error('Sign in to edit your account.'));
  }
  const user = session.actingUser;

  const name = formValue(form, 'name');
  const phone = formValue(form, 'phone');
  const timezone = formValue(form, 'timezone');

  try {
    await updateAccountProfile({
      userId: user.id,
      name,
      phone,
      timezone,
    });
  } catch (error) {
    return await fail('/account', error);
  }

  revalidatePath('/account');
  return await succeed('/account', 'Your account was updated.');
}

export async function sendCurrentEmailVerificationAction(): Promise<void> {
  const session = await getActingUser();
  if (!session) {
    return await fail('/sign-in', new Error('Sign in to verify your email.'));
  }
  const user = session.actingUser;
  if (user.emailVerifiedAt) {
    return await succeed('/account', 'Your email is already verified.');
  }

  let path: string;
  try {
    ({ path } = await sendVerificationEmail(user));
  } catch (error) {
    return await fail('/account', error);
  }

  return await succeed(
    '/account',
    'Verification link sent to your current email.',
    shouldShowDevVerificationLink() ? { verifyLink: path } : {},
  );
}

export async function requestEmailChangeAction(form: FormData): Promise<void> {
  const session = await getActingUser();
  if (!session) {
    return await fail('/sign-in', new Error('Sign in to change your email.'));
  }
  const user = session.actingUser;

  const newEmail = formValue(form, 'newEmail');
  let result: Awaited<ReturnType<typeof requestEmailChange>>;

  try {
    result = await requestEmailChange(user.id, newEmail);
  } catch (error) {
    return await fail('/account', error);
  }

  return await succeed(
    '/account',
    'Verification link sent to the new address. Your current email stays active until you open it.',
    result.path && shouldShowDevEmailChangeLink() ? { link: result.path } : {},
  );
}
