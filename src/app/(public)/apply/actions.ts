'use server';

import { requireApplicant } from '@/lib/auth/session';
import { submitApplication } from '@/lib/domain/applications';
import {
  fail,
  formDate,
  formMoneyCents,
  formNumber,
  formOptionalValue,
  formValue,
} from '@/lib/actions/helpers';
import { succeed } from '@/lib/actions/helpers';

function fileFrom(form: FormData, key: string): File {
  const value = form.get(key);
  if (!(value instanceof File) || value.size === 0) {
    throw new Error('Upload every required document.');
  }
  return value;
}

export async function submitApplicationAction(form: FormData): Promise<void> {
  const user = await requireApplicant();
  const propertyId = formValue(form, 'propertyId');

  try {
    await submitApplication({
      userId: user.id,
      propertyId,
      unitId: formValue(form, 'unitId'),
      firstName: formValue(form, 'firstName'),
      lastName: formValue(form, 'lastName'),
      email: user.email,
      phone: formValue(form, 'phone'),
      currentAddress: formValue(form, 'currentAddress'),
      employer: formValue(form, 'employer'),
      monthlyIncomeCents: formMoneyCents(form, 'monthlyIncome'),
      moveInDate: formDate(form, 'moveInDate'),
      occupants: formNumber(form, 'occupants'),
      hasPets: formValue(form, 'hasPets') === 'true',
      coResidents: formOptionalValue(form, 'coResidents'),
      message: formValue(form, 'message') || null,
      documents: {
        PAYSTUB: fileFrom(form, 'paystub'),
        ID: fileFrom(form, 'idDocument'),
        CREDIT_REPORT: fileFrom(form, 'creditReport'),
      },
    });
  } catch (error) {
    return await fail(`/apply/${propertyId}`, error);
  }

  return await succeed('/my-applications', 'Application submitted. The owner will review it.');
}
