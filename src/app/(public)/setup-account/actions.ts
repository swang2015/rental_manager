'use server';

import { redirect } from 'next/navigation';
import { createSession } from '@/lib/auth/session';
import { completeAccountSetup } from '@/lib/domain/viewings';
import { fail, formValue } from '@/lib/actions/helpers';

export async function setupAccountAction(form: FormData): Promise<void> {
  const token = formValue(form, 'token');
  const password = formValue(form, 'password');
  const confirm = formValue(form, 'confirm');

  try {
    if (password !== confirm) throw new Error('The passwords do not match.');
    const userId = await completeAccountSetup(token, password);
    await createSession(userId);
  } catch (error) {
    return await fail(`/setup-account/${token}`, error);
  }

  redirect('/appointments');
}
