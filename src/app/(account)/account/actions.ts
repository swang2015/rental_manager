'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/auth/session';
import { updateAccountProfile } from '@/lib/auth/account';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function updateAccountAction(form: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) {
    return await fail('/sign-in', new Error('Sign in to edit your account.'));
  }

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
