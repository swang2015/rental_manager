'use server';

import { revalidatePath } from 'next/cache';
import { requireVerifiedOwner } from '@/lib/auth/session';
import type { ScopedDb } from '@/lib/db/scoped';
import { createShowingBlock, removeShowingBlock } from '@/lib/domain/viewings';
import { fail, formOptionalValue, formValue, succeed } from '@/lib/actions/helpers';

function calendarPath(propertyId: string, date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return `/showings/${propertyId}`;
  return `/showings/${propertyId}?month=${date.slice(0, 7)}&date=${date}`;
}

function returnPath(propertyId: string, date: string, requested: string): string {
  if (/^\/(properties|showings)\/[a-zA-Z0-9]+$/.test(requested)) return requested;
  return calendarPath(propertyId, date);
}

function revalidateShowing(propertyId: string): void {
  revalidatePath('/showings');
  revalidatePath(`/showings/${propertyId}`);
  revalidatePath('/calendar');
  revalidatePath(`/calendar/${propertyId}`);
  revalidatePath('/listings');
  revalidatePath('/properties');
}

async function ownedProperty(db: ScopedDb, propertyId: string) {
  const property = await db.property.findFirst({ where: { id: propertyId } });
  if (!property) throw new Error('Property not found.');
  if (property.type !== 'RENTAL') throw new Error('Only rental properties can host showings.');
  return property;
}

export async function createBlockAction(form: FormData): Promise<void> {
  const { db, user } = await requireVerifiedOwner();
  const propertyId = formValue(form, 'propertyId');
  const date = formValue(form, 'date');
  const path = returnPath(propertyId, date, formValue(form, 'returnTo'));
  let count = 0;

  try {
    await ownedProperty(db, propertyId);
    const result = await createShowingBlock({
      propertyId,
      createdByUserId: user.id,
      date,
      startTime: formValue(form, 'startTime'),
      endTime: formValue(form, 'endTime'),
      note: formOptionalValue(form, 'note'),
      recurrence: formValue(form, 'recurrence') === 'WEEKLY' ? 'WEEKLY' : 'NONE',
      repeatUntil: formOptionalValue(form, 'repeatUntil'),
    });
    count = result.count;
  } catch (error) {
    return await fail(path, error);
  }

  revalidateShowing(propertyId);
  return await succeed(
    path,
    count > 1
      ? `${count} weekly blocked times added.`
      : 'Time blocked. No showings can be booked then.',
  );
}

export async function removeBlockAction(form: FormData): Promise<void> {
  const { db } = await requireVerifiedOwner();
  const propertyId = formValue(form, 'propertyId');
  const blockId = formValue(form, 'blockId');
  const date = formValue(form, 'date');
  const series = formValue(form, 'series') === 'true';
  const path = returnPath(propertyId, date, formValue(form, 'returnTo'));
  let count = 0;

  try {
    await ownedProperty(db, propertyId);
    count = await removeShowingBlock(propertyId, blockId, series);
  } catch (error) {
    return await fail(path, error);
  }

  revalidateShowing(propertyId);
  return await succeed(
    path,
    series ? `${count} recurring blocks removed.` : 'Blocked time removed.',
  );
}
