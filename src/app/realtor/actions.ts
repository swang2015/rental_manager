'use server';

import { revalidatePath } from 'next/cache';
import { hasRole, requireRealtor } from '@/lib/auth/session';
import { assertCanManageProperty, createViewingSlots } from '@/lib/domain/viewings';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function createSlotsAction(form: FormData): Promise<void> {
  const user = await requireRealtor();
  const propertyId = formValue(form, 'propertyId');

  let count = 0;
  try {
    if (!user.isSuperAdmin && !hasRole(user, 'ADMIN')) {
      await assertCanManageProperty(user, propertyId);
    }
    count = await createViewingSlots({
      propertyId,
      date: formValue(form, 'date'),
      startTime: formValue(form, 'startTime'),
      endTime: formValue(form, 'endTime'),
      createdByUserId: user.id,
    });
  } catch (error) {
    return await fail('/realtor', error);
  }

  revalidatePath('/realtor');
  return await succeed('/realtor', `${count} showing slot${count === 1 ? '' : 's'} added.`);
}
