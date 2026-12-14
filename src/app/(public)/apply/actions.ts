'use server';

import { requireApplicant } from '@/lib/auth/session';
import {
  applicantProfileInputFromForm,
  createApplicantProfile,
  getApplicantProfile,
  updateApplicantProfile,
} from '@/lib/domain/applicant-profiles';
import { submitApplication } from '@/lib/domain/applications';
import { fail, formDate, formOptionalValue, formValue } from '@/lib/actions/helpers';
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
  const profileId = formOptionalValue(form, 'profileId');

  try {
    const profileInput = applicantProfileInputFromForm(form);
    const profile =
      profileId && profileId !== 'new'
        ? await (async () => {
            const existing = await getApplicantProfile(user.id, profileId);
            if (!existing) throw new Error('Choose an applicant profile.');
            return updateApplicantProfile(user.id, profileId, profileInput);
          })()
        : await createApplicantProfile(user.id, profileInput);

    await submitApplication({
      userId: user.id,
      propertyId,
      unitId: formValue(form, 'unitId'),
      applicantProfileId: profile.id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: user.email,
      phone: profile.phone,
      currentAddress: profile.currentAddress,
      employer: profile.employer,
      monthlyIncomeCents: profile.monthlyIncomeCents,
      moveInDate: formDate(form, 'moveInDate'),
      occupants: profile.occupants,
      hasPets: profile.hasPets,
      coResidents: profile.coResidents,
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
