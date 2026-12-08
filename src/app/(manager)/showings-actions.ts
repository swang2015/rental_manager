'use server';

import { revalidatePath } from 'next/cache';
import { requireVerifiedOwner } from '@/lib/auth/session';
import type { ScopedDb } from '@/lib/db/scoped';
import {
  createShowingBlock,
  createViewingSlots,
  removeOpenSlot,
  removeShowingBlock,
} from '@/lib/domain/viewings';
import { fail, formOptionalValue, formValue, succeed } from '@/lib/actions/helpers';

function calendarPath(propertyId: string, date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return `/showings/${propertyId}`;
  return `/showings/${propertyId}?month=${date.slice(0, 7)}&date=${date}`;
}

function addHalfHour(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  const total = hour * 60 + minute + 30;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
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

export async function createSlotAction(form: FormData): Promise<void> {
  const { db, user } = await requireVerifiedOwner();
  const propertyId = formValue(form, 'propertyId');
  const date = formValue(form, 'date');
  const time = formValue(form, 'time');
  const path = calendarPath(propertyId, date);

  try {
    await ownedProperty(db, propertyId);
    const count = await createViewingSlots({
      propertyId,
      date,
      startTime: time,
      endTime: addHalfHour(time),
      createdByUserId: user.id,
    });
    if (count === 0) throw new Error('That time is blocked or already has a slot.');
  } catch (error) {
    return await fail(path, error);
  }

  revalidateShowing(propertyId);
  return await succeed(path, 'Showing slot added.');
}

export async function removeSlotAction(form: FormData): Promise<void> {
  const { db } = await requireVerifiedOwner();
  const propertyId = formValue(form, 'propertyId');
  const slotId = formValue(form, 'slotId');
  const date = formValue(form, 'date');
  const path = calendarPath(propertyId, date);

  try {
    await ownedProperty(db, propertyId);
    await removeOpenSlot(propertyId, slotId);
  } catch (error) {
    return await fail(path, error);
  }

  revalidateShowing(propertyId);
  return await succeed(path, 'Showing slot removed.');
}

export async function createBlockAction(form: FormData): Promise<void> {
  const { db, user } = await requireVerifiedOwner();
  const propertyId = formValue(form, 'propertyId');
  const date = formValue(form, 'date');
  const path = calendarPath(propertyId, date);

  try {
    await ownedProperty(db, propertyId);
    await createShowingBlock({
      propertyId,
      createdByUserId: user.id,
      date,
      startTime: formValue(form, 'startTime'),
      endTime: formValue(form, 'endTime'),
      note: formOptionalValue(form, 'note'),
    });
  } catch (error) {
    return await fail(path, error);
  }

  revalidateShowing(propertyId);
  return await succeed(path, 'Time blocked. No showings can be added then.');
}

export async function removeBlockAction(form: FormData): Promise<void> {
  const { db } = await requireVerifiedOwner();
  const propertyId = formValue(form, 'propertyId');
  const blockId = formValue(form, 'blockId');
  const date = formValue(form, 'date');
  const path = calendarPath(propertyId, date);

  try {
    await ownedProperty(db, propertyId);
    await removeShowingBlock(propertyId, blockId);
  } catch (error) {
    return await fail(path, error);
  }

  revalidateShowing(propertyId);
  return await succeed(path, 'Blocked time removed.');
}
