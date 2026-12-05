'use server';

import { revalidatePath } from 'next/cache';
import { requireManager } from '@/lib/auth/session';
import {
  archiveProperty,
  archiveUnit,
  createProperty,
  createUnit,
  removeUnit,
  setUnitAvailable,
  setUnitOffMarket,
  updateProperty,
  updateUnit,
} from '@/lib/domain/properties';
import {
  fail,
  formMoneyCents,
  formNumber,
  formOptionalValue,
  formValue,
  succeed,
} from '@/lib/actions/helpers';

function propertyType(form: FormData): 'RENTAL' | 'RESIDENCE' {
  return formValue(form, 'type') === 'RESIDENCE' ? 'RESIDENCE' : 'RENTAL';
}

export async function createPropertyAction(form: FormData): Promise<void> {
  const { db, ownerUserId } = await requireManager();
  try {
    await createProperty(db, ownerUserId, {
      type: propertyType(form),
      name: formValue(form, 'name'),
      addressLine1: formValue(form, 'addressLine1'),
      city: formValue(form, 'city'),
      region: formValue(form, 'region'),
      postalCode: formValue(form, 'postalCode'),
      notes: formOptionalValue(form, 'notes'),
    });
  } catch (error) {
    fail('/properties', error);
  }
  revalidatePath('/properties');
  succeed('/properties', 'Property created.');
}

export async function updatePropertyAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await updateProperty(db, propertyId, {
      type: propertyType(form),
      description: formOptionalValue(form, 'description'),
      published: formValue(form, 'published') === 'true',
      realtorUserId: formOptionalValue(form, 'realtorUserId'),
      name: formValue(form, 'name'),
      addressLine1: formValue(form, 'addressLine1'),
      city: formValue(form, 'city'),
      region: formValue(form, 'region'),
      postalCode: formValue(form, 'postalCode'),
      notes: formOptionalValue(form, 'notes'),
    });
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  succeed(`/properties/${propertyId}`, 'Property updated.');
}

export async function archivePropertyAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await archiveProperty(db, propertyId);
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }
  revalidatePath('/properties');
  succeed('/properties', 'Property archived.');
}

export async function createUnitAction(form: FormData): Promise<void> {
  const { db, ownerUserId } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await createUnit(db, ownerUserId, propertyId, {
      label: formValue(form, 'label'),
      bedrooms: formNumber(form, 'bedrooms'),
      bathrooms: formNumber(form, 'bathrooms'),
      rentAmountCents: formMoneyCents(form, 'rentAmount'),
    });
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  succeed(`/properties/${propertyId}`, 'Unit added.');
}

export async function updateUnitAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  const unitId = formValue(form, 'unitId');
  try {
    await updateUnit(db, unitId, {
      label: formValue(form, 'label'),
      bedrooms: formNumber(form, 'bedrooms'),
      bathrooms: formNumber(form, 'bathrooms'),
      rentAmountCents: formMoneyCents(form, 'rentAmount'),
    });
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  succeed(`/properties/${propertyId}`, 'Unit updated.');
}

export async function setUnitStatusAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  const unitId = formValue(form, 'unitId');
  const status = formValue(form, 'status');
  try {
    if (status === 'OFF_MARKET') {
      await setUnitOffMarket(db, unitId);
    } else {
      await setUnitAvailable(db, unitId);
    }
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  succeed(`/properties/${propertyId}`, 'Unit status updated.');
}

export async function archiveUnitAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await archiveUnit(db, formValue(form, 'unitId'));
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  succeed(`/properties/${propertyId}`, 'Unit archived.');
}

export async function removeUnitAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await removeUnit(db, formValue(form, 'unitId'));
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  succeed(`/properties/${propertyId}`, 'Unit removed.');
}

export async function resubmitPropertyAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');

  try {
    const result = await db.property.updateMany({
      where: { id: propertyId, verification: 'REJECTED' },
      data: { verification: 'PENDING', rejectionReason: null },
    });
    if (result.count === 0) throw new Error('This property cannot be resubmitted.');
  } catch (error) {
    fail(`/properties/${propertyId}`, error);
  }

  revalidatePath('/properties');
  revalidatePath(`/properties/${propertyId}`);
  succeed(`/properties/${propertyId}`, 'Property resubmitted for verification.');
}
