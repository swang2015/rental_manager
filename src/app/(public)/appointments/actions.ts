'use server';

import {
  cancelAppointment,
  rescheduleAppointment,
} from '@/lib/domain/viewings';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function rescheduleAction(form: FormData): Promise<void> {
  const token = formValue(form, 'token');
  const slotId = formValue(form, 'slotId');

  try {
    if (!slotId) throw new Error('Choose a new time.');
    await rescheduleAppointment(token, slotId);
  } catch (error) {
    return await fail(`/appointments/${token}`, error);
  }

  return await succeed(`/appointments/${token}`, 'Your showing has been rescheduled. Check your email.');
}

export async function cancelAction(form: FormData): Promise<void> {
  const token = formValue(form, 'token');
  try {
    await cancelAppointment(token);
  } catch (error) {
    return await fail(`/appointments/${token}`, error);
  }

  return await succeed(`/appointments/${token}`, 'Your showing has been cancelled. Check your email.');
}
