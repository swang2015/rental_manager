'use server';

import type { DocumentKind } from '@prisma/client';
import { requireApplicant } from '@/lib/auth/session';
import {
  APPLICANT_PROFILE_DOCUMENT_KINDS,
  applicantProfileInputFromForm,
  getApplicantProfile,
  updateApplicantProfile,
} from '@/lib/domain/applicant-profiles';
import { documentKindLabel, submitApplication } from '@/lib/domain/applications';
import { fail, formDate, formOptionalValue, formValue } from '@/lib/actions/helpers';
import { succeed } from '@/lib/actions/helpers';

export async function submitApplicationAction(form: FormData): Promise<void> {
  const user = await requireApplicant();
  const propertyId = formValue(form, 'propertyId');
  const profileId = formOptionalValue(form, 'profileId');

  try {
    if (!profileId || profileId === 'new') throw new Error('Choose an applicant profile.');
    const existing = await getApplicantProfile(user.id, profileId);
    if (!existing) throw new Error('Choose an applicant profile.');

    await updateApplicantProfile(user.id, profileId, applicantProfileInputFromForm(form));
    const profile = await getApplicantProfile(user.id, profileId);
    if (!profile) throw new Error('Applicant profile not found.');

    const documents = {} as Record<DocumentKind, (typeof profile.documents)[number]>;
    for (const kind of APPLICANT_PROFILE_DOCUMENT_KINDS) {
      const document = profile.documents.find((item) => item.kind === kind);
      if (!document) {
        throw new Error(
          `Add a ${documentKindLabel(kind)} to this applicant profile before applying.`,
        );
      }
      documents[kind] = document;
    }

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
        PAYSTUB: {
          filename: documents.PAYSTUB.filename,
          contentType: documents.PAYSTUB.contentType,
          sizeBytes: documents.PAYSTUB.sizeBytes,
          storageKey: documents.PAYSTUB.storageKey,
        },
        ID: {
          filename: documents.ID.filename,
          contentType: documents.ID.contentType,
          sizeBytes: documents.ID.sizeBytes,
          storageKey: documents.ID.storageKey,
        },
        CREDIT_REPORT: {
          filename: documents.CREDIT_REPORT.filename,
          contentType: documents.CREDIT_REPORT.contentType,
          sizeBytes: documents.CREDIT_REPORT.sizeBytes,
          storageKey: documents.CREDIT_REPORT.storageKey,
        },
      },
    });
  } catch (error) {
    return await fail(`/apply/${propertyId}`, error);
  }

  return await succeed('/my-applications', 'Application submitted. The owner will review it.');
}
