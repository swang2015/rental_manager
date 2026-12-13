'use server';

import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { bookViewing } from '@/lib/domain/viewings';
import { fail, formValue } from '@/lib/actions/helpers';

export async function bookCalendarAction(form: FormData): Promise<void> {
  const propertyId = formValue(form, 'propertyId');
  const slotId = formValue(form, 'slotId');
  const month = formValue(form, 'month');
  const date = formValue(form, 'date');
  const requestedReturnTo = formValue(form, 'returnTo');
  const returnTo = /^\/(calendar|listings)\/[a-zA-Z0-9]+$/.test(requestedReturnTo)
    ? requestedReturnTo
    : `/calendar/${propertyId}`;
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
    const params = new URLSearchParams({ month, date, slot: slotId });
    return await fail(`${returnTo}?${params.toString()}`, error);
  }

  redirect(`/appointments/${manageToken}`);
}
