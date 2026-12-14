import { prisma } from '@/lib/db';
import { assertCondition, assertFound } from '@/lib/domain/errors';
import { formMoneyCents, formNumber, formOptionalValue, formValue } from '@/lib/actions/helpers';

export type ApplicantProfileInput = {
  firstName: string;
  lastName: string;
  phone: string;
  currentAddress: string;
  employer: string;
  monthlyIncomeCents: number;
  occupants: number;
  hasPets: boolean;
  coResidents?: string | null;
};

export function applicantProfileInputFromForm(form: FormData): ApplicantProfileInput {
  return {
    firstName: formValue(form, 'firstName'),
    lastName: formValue(form, 'lastName'),
    phone: formValue(form, 'phone'),
    currentAddress: formValue(form, 'currentAddress'),
    employer: formValue(form, 'employer'),
    monthlyIncomeCents: formMoneyCents(form, 'monthlyIncome'),
    occupants: formNumber(form, 'occupants'),
    hasPets: formValue(form, 'hasPets') === 'true',
    coResidents: formOptionalValue(form, 'coResidents'),
  };
}

function normalizeApplicantProfile(input: ApplicantProfileInput) {
  assertCondition(input.firstName.trim().length > 0, 'First name is required.');
  assertCondition(input.lastName.trim().length > 0, 'Last name is required.');
  assertCondition(input.phone.trim().length > 0, 'Phone is required.');
  assertCondition(input.currentAddress.trim().length > 0, 'Current address is required.');
  assertCondition(input.employer.trim().length > 0, 'Employer is required.');
  assertCondition(input.monthlyIncomeCents > 0, 'Monthly income is required.');
  assertCondition(input.occupants >= 1, 'At least one occupant is required.');

  return {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    phone: input.phone.trim(),
    currentAddress: input.currentAddress.trim(),
    employer: input.employer.trim(),
    monthlyIncomeCents: input.monthlyIncomeCents,
    occupants: input.occupants,
    hasPets: input.hasPets,
    coResidents: input.coResidents?.trim() || null,
  };
}

export async function listApplicantProfiles(userId: string) {
  return prisma.applicantProfile.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  });
}

export async function getApplicantProfile(userId: string, profileId: string) {
  return prisma.applicantProfile.findFirst({
    where: { id: profileId, userId },
  });
}

export async function createApplicantProfile(userId: string, input: ApplicantProfileInput) {
  return prisma.applicantProfile.create({
    data: { userId, ...normalizeApplicantProfile(input) },
  });
}

export async function updateApplicantProfile(
  userId: string,
  profileId: string,
  input: ApplicantProfileInput,
) {
  const existing = assertFound(
    await getApplicantProfile(userId, profileId),
    'Applicant profile not found.',
  );
  const result = await prisma.applicantProfile.updateMany({
    where: { id: existing.id, userId },
    data: normalizeApplicantProfile(input),
  });
  assertCondition(result.count === 1, 'Applicant profile not found.', 'not_found');
  return assertFound(await getApplicantProfile(userId, profileId), 'Applicant profile not found.');
}

export async function deleteApplicantProfile(userId: string, profileId: string) {
  const result = await prisma.applicantProfile.deleteMany({
    where: { id: profileId, userId },
  });
  assertCondition(result.count === 1, 'Applicant profile not found.', 'not_found');
}
