'use server';

import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { bookViewing } from '@/lib/domain/viewings';
import { fail, formValue } from '@/lib/actions/helpers';

export async function bookSlotAction(form: FormData): Promise<void> {
  const slotId = formValue(form, 'slotId');
  const user = await getSessionUser();

  let manageToken = '';
  try {
    const result = await bookViewing({
      slotId,
      name: formValue(form, 'name'),
      password: formValue(form, 'password') || undefined,
      email: formValue(form, 'email'),
      phone: formValue(form, 'phone') || null,
      notes: formValue(form, 'notes') || null,
      userId: user?.id ?? null,
    });
    manageToken = result.manageToken;
  } catch (error) {
    return await fail(`/book/${slotId}`, error);
  }

  redirect(`/appointments/${manageToken}`);
}
