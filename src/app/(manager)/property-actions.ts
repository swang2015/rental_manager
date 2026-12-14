'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requireManager } from '@/lib/auth/session';
import {
  archiveProperty,
  archiveUnit,
  createProperty,
  createUnit,
  removeUnit,
  setShowingsEnabled,
  setUnitAvailable,
  setUnitOffMarket,
  updateProperty,
  updateUnit,
} from '@/lib/domain/properties';
import { putDocument } from '@/lib/storage';
import { publishListing } from '@/lib/domain/publications';
import { createShowingBlock } from '@/lib/domain/viewings';
import { createUnitEvent, removeUnitEvent } from '@/lib/domain/unit-events';
import {
  fail,
  formMoneyCents,
  formNumber,
  formOptionalValue,
  formValue,
  succeed,
} from '@/lib/actions/helpers';

function listingFields(form: FormData) {
  return {
    bedrooms: formNumber(form, 'bedrooms'),
    bathrooms: formNumber(form, 'bathrooms'),
    rentAmountCents: formMoneyCents(form, 'rentAmount'),
    petsAllowed: formValue(form, 'petsAllowed') === 'true',
    photoUrls: formValue(form, 'photoUrls')
      .split(/\r?\n/)
      .map((url) => url.trim())
      .filter(Boolean)
      .slice(0, 20),
    videoUrl: formOptionalValue(form, 'videoUrl'),
  };
}

export async function createPropertyAction(form: FormData): Promise<void> {
  const { db, ownerUserId } = await requireManager();
  try {
    const alias = formValue(form, 'alias');
    await createProperty(db, ownerUserId, {
      name: alias,
      addressLine1: formValue(form, 'addressLine1'),
      city: formValue(form, 'city'),
      region: formValue(form, 'region'),
      postalCode: formValue(form, 'postalCode'),
      notes: alias || null,
    });
  } catch (error) {
    return await fail('/properties', error);
  }
  revalidatePath('/properties');
  return await succeed('/properties', 'Property created.');
}

export async function updatePropertyAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    const alias = formValue(form, 'alias');
    await updateProperty(db, propertyId, {
      description: formOptionalValue(form, 'description'),
      published: formValue(form, 'published') === 'true',
      realtorUserId: formOptionalValue(form, 'realtorUserId'),
      name: alias,
      addressLine1: formValue(form, 'addressLine1'),
      city: formValue(form, 'city'),
      region: formValue(form, 'region'),
      postalCode: formValue(form, 'postalCode'),
      notes: alias || null,
      ...listingFields(form),
    });
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Property updated.');
}

export async function setShowingsPublicAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  const enabled = formValue(form, 'enabled') === 'true';
  const requested = formValue(form, 'returnTo');
  const returnTo =
    requested === '/showings' ||
    requested === '/properties' ||
    /^\/showings\/[a-zA-Z0-9]+$/.test(requested)
      ? requested
      : `/properties/${propertyId}`;

  try {
    await setShowingsEnabled(db, propertyId, enabled);
  } catch (error) {
    return await fail(returnTo, error);
  }

  revalidatePath('/listings');
  revalidatePath('/calendar');
  revalidatePath(`/calendar/${propertyId}`);
  revalidatePath('/properties');
  revalidatePath('/showings');
  revalidatePath(`/showings/${propertyId}`);
  revalidatePath(`/properties/${propertyId}`);
  return await succeed(
    returnTo,
    enabled
      ? 'This property is now listed publicly with its own showing calendar.'
      : 'This property is no longer publicly listed.',
  );
}

export async function archivePropertyAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await archiveProperty(db, propertyId);
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }
  revalidatePath('/properties');
  return await succeed('/properties', 'Property archived.');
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
    return await fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Unit added.');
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
    return await fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Unit updated.');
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
    return await fail(`/properties/${propertyId}`, error);
  }
  revalidatePath('/dashboard');
  revalidatePath('/properties');
  revalidatePath(`/properties/${propertyId}`);
  revalidatePath('/listings');
  revalidatePath(`/listings/${propertyId}`);
  revalidatePath('/calendar');
  revalidatePath(`/calendar/${propertyId}`);
  revalidatePath('/leases');
  return await succeed(
    `/properties/${propertyId}`,
    status === 'OFF_MARKET' ? 'Property marked off-market.' : 'Property marked available.',
  );
}

export async function archiveUnitAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await archiveUnit(db, formValue(form, 'unitId'));
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Unit archived.');
}

export async function removeUnitAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  try {
    await removeUnit(db, formValue(form, 'unitId'));
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }
  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Unit removed.');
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
    return await fail(`/properties/${propertyId}`, error);
  }

  revalidatePath('/properties');
  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Property resubmitted for verification.');
}

async function storePhotos(propertyId: string, form: FormData): Promise<string[]> {
  const files = form
    .getAll('photos')
    .filter((value): value is File => value instanceof File && value.size > 0);
  const keys: string[] = [];

  for (const file of files) {
    if (!file.type.startsWith('image/')) throw new Error('Photos must be image files.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Each photo must be under 10 MB.');
    const key = `properties/${propertyId}/photos/${randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    await putDocument(key, new Uint8Array(await file.arrayBuffer()), file.type);
    keys.push(key);
  }

  return keys;
}

async function storeVideo(propertyId: string, form: FormData): Promise<string | null> {
  const value = form.get('video');
  if (!(value instanceof File) || value.size === 0) return null;
  if (!value.type.startsWith('video/')) throw new Error('The tour must be a video file.');
  if (value.size > 50 * 1024 * 1024) throw new Error('The video must be under 50 MB.');
  const key = `properties/${propertyId}/video/${randomUUID()}-${value.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  await putDocument(key, new Uint8Array(await value.arrayBuffer()), value.type);
  return key;
}

export async function updatePropertyAddressAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  const alias = formValue(form, 'alias');

  try {
    await updateProperty(db, propertyId, {
      name: alias,
      addressLine1: formValue(form, 'addressLine1'),
      city: formValue(form, 'city'),
      region: formValue(form, 'region'),
      postalCode: formValue(form, 'postalCode'),
      notes: alias || null,
    });
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }

  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Address updated.');
}

export async function updatePropertyListingAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');

  try {
    const property = await db.property.findFirst({ where: { id: propertyId } });
    if (!property) throw new Error('Property not found.');

    const newPhotos = await storePhotos(propertyId, form);
    const newVideo = await storeVideo(propertyId, form);

    await updateProperty(db, propertyId, {
      name: property.name,
      addressLine1: property.addressLine1,
      city: property.city,
      region: property.region,
      postalCode: property.postalCode,
      bedrooms: formNumber(form, 'bedrooms'),
      bathrooms: formNumber(form, 'bathrooms'),
      rentAmountCents: formMoneyCents(form, 'rentAmount'),
      petsAllowed: formValue(form, 'petsAllowed') === 'true',
      description: formOptionalValue(form, 'description'),
      photoUrls: [...property.photoUrls, ...newPhotos],
      videoUrl: newVideo ?? property.videoUrl,
    });
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }

  revalidatePath(`/properties/${propertyId}`);
  return await succeed(`/properties/${propertyId}`, 'Rental listing updated.');
}

export async function createUnavailableAction(form: FormData): Promise<void> {
  const { db, user } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  const title = formValue(form, 'title');

  try {
    const property = await db.property.findFirst({ where: { id: propertyId } });
    if (!property) throw new Error('Property not found.');

    if (title.trim()) {
      await createUnitEvent({
        propertyId,
        unitId: formOptionalValue(form, 'unitId'),
        createdByUserId: user.id,
        title,
        date: formValue(form, 'date'),
        startTime: formValue(form, 'startTime'),
        endTime: formValue(form, 'endTime'),
        note: formOptionalValue(form, 'note'),
      });
    } else {
      await createShowingBlock({
        propertyId,
        createdByUserId: user.id,
        date: formValue(form, 'date'),
        startTime: formValue(form, 'startTime'),
        endTime: formValue(form, 'endTime'),
        note: formOptionalValue(form, 'note'),
        recurrence: formValue(form, 'recurrence') === 'WEEKLY' ? 'WEEKLY' : 'NONE',
        repeatUntil: formOptionalValue(form, 'repeatUntil'),
      });
    }
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }

  revalidatePath('/properties');
  revalidatePath(`/properties/${propertyId}`);
  revalidatePath('/showings');
  revalidatePath(`/showings/${propertyId}`);
  revalidatePath(`/calendar/${propertyId}`);
  revalidatePath('/listings');
  return await succeed(
    `/properties/${propertyId}`,
    title.trim() ? 'Unit event added.' : 'Blocked time added.',
  );
}

export async function createUnitEventAction(form: FormData): Promise<void> {
  const { db, user } = await requireManager();
  const propertyId = formValue(form, 'propertyId');

  try {
    const property = await db.property.findFirst({ where: { id: propertyId } });
    if (!property) throw new Error('Property not found.');

    await createUnitEvent({
      propertyId,
      unitId: formOptionalValue(form, 'unitId'),
      createdByUserId: user.id,
      title: formValue(form, 'title'),
      date: formValue(form, 'date'),
      startTime: formValue(form, 'startTime'),
      endTime: formValue(form, 'endTime'),
      note: formOptionalValue(form, 'note'),
    });
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }

  revalidatePath('/properties');
  revalidatePath(`/properties/${propertyId}`);
  revalidatePath('/showings');
  revalidatePath(`/showings/${propertyId}`);
  revalidatePath(`/calendar/${propertyId}`);
  revalidatePath('/listings');
  return await succeed(`/properties/${propertyId}`, 'Unit event added.');
}

export async function removeUnitEventAction(form: FormData): Promise<void> {
  const { db } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  const eventId = formValue(form, 'eventId');

  try {
    const property = await db.property.findFirst({ where: { id: propertyId } });
    if (!property) throw new Error('Property not found.');
    await removeUnitEvent(propertyId, eventId);
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }

  revalidatePath(`/properties/${propertyId}`);
  revalidatePath(`/showings/${propertyId}`);
  revalidatePath(`/calendar/${propertyId}`);
  revalidatePath('/listings');
  return await succeed(`/properties/${propertyId}`, 'Unit event removed.');
}

export async function publishPropertyAction(form: FormData): Promise<void> {
  const { ownerUserId } = await requireManager();
  const propertyId = formValue(form, 'propertyId');
  const platforms = form
    .getAll('platforms')
    .filter((value): value is string => typeof value === 'string');

  try {
    await publishListing(ownerUserId, propertyId, platforms);
  } catch (error) {
    return await fail(`/properties/${propertyId}`, error);
  }

  revalidatePath(`/properties/${propertyId}`);
  return await succeed(
    `/properties/${propertyId}`,
    'Listing published. You can publish again to refresh it.',
  );
}
