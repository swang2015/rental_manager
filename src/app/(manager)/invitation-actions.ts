'use server';

import { revalidatePath } from 'next/cache';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function deletePendingInvitationAction(form: FormData): Promise<void> {
  const { db } = await requireVerifiedOwner();
  const invitationId = formValue(form, 'invitationId');
  const path = formValue(form, 'path') || '/tenants';

  try {
    const result = await db.invitation.deleteMany({
      where: { id: invitationId, acceptedAt: null },
    });
    if (result.count === 0) throw new Error('Invitation not found or already accepted.');
  } catch (error) {
    return await fail(path, error);
  }

  revalidatePath(path);
  return await succeed(path, 'Invitation deleted.');
}
