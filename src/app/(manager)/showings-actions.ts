'use server';

import { revalidatePath } from 'next/cache';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { createViewingSlots } from '@/lib/domain/viewings';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

export async function createSlotsAction(form: FormData): Promise<void> {
  const { db, user } = await requireVerifiedOwner();
  const propertyId = formValue(form, 'propertyId');

  let count = 0;
  try {
    const property = await db.property.findFirst({ where: { id: propertyId } });
    if (!property) throw new Error('Property not found.');
    if (property.type !== 'RENTAL') throw new Error('Only rental properties can host showings.');

    count = await createViewingSlots({
      propertyId,
      date: formValue(form, 'date'),
      startTime: formValue(form, 'startTime'),
      endTime: formValue(form, 'endTime'),
      createdByUserId: user.id,
    });
  } catch (error) {
    return await fail('/showings', error);
  }

  revalidatePath('/showings');
  return await succeed('/showings', `${count} showing slot${count === 1 ? '' : 's'} added.`);
}
