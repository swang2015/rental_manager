'use server';

import { revalidatePath } from 'next/cache';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { createRequest } from '@/lib/domain/maintenance';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function createHomeRequestAction(form: FormData): Promise<void> {
  const { db, ownerUserId, user } = await requireVerifiedOwner();

  let requestId: string;
  try {
    const request = await createRequest(db, ownerUserId, {
      propertyId: formValue(form, 'propertyId'),
      category: formValue(form, 'category'),
      description: formValue(form, 'description'),
      priority: formValue(form, 'priority') as 'LOW' | 'MEDIUM' | 'URGENT',
      createdByUserId: user.id,
    });
    requestId = request.id;
  } catch (error) {
    fail('/home', error);
  }

  revalidatePath('/home');
  succeed(`/maintenance/${requestId}`, 'Request created.');
}
