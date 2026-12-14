'use server';

import { revalidatePath } from 'next/cache';
import { requireTenant } from '@/lib/auth/session';
import {
  applicantProfileFilesFromForm,
  applicantProfileInputFromForm,
  createApplicantProfile,
  deleteApplicantProfile,
  updateApplicantProfile,
} from '@/lib/domain/applicant-profiles';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

const PATH = '/portal/applicant-profiles';

function profileSaveError(error: unknown): Error {
  const reason = error instanceof Error ? error.message : 'Something went wrong.';
  return new Error(`Failed to save applicant profile: ${reason}`);
}

export async function createApplicantProfileAction(form: FormData): Promise<void> {
  const context = await requireTenant();
  try {
    await createApplicantProfile(
      context.identityUser.id,
      applicantProfileInputFromForm(form),
      applicantProfileFilesFromForm(form),
    );
  } catch (error) {
    return await fail(PATH, profileSaveError(error));
  }
  revalidatePath(PATH);
  return await succeed(PATH, 'Applicant profile created.');
}

export async function updateApplicantProfileAction(form: FormData): Promise<void> {
  const context = await requireTenant();
  const profileId = formValue(form, 'profileId');
  try {
    await updateApplicantProfile(
      context.identityUser.id,
      profileId,
      applicantProfileInputFromForm(form),
      applicantProfileFilesFromForm(form),
    );
  } catch (error) {
    return await fail(`${PATH}?edit=${encodeURIComponent(profileId)}`, profileSaveError(error));
  }
  revalidatePath(PATH);
  return await succeed(PATH, 'Applicant profile updated.');
}

export async function deleteApplicantProfileAction(form: FormData): Promise<void> {
  const context = await requireTenant();
  const profileId = formValue(form, 'profileId');
  try {
    await deleteApplicantProfile(context.identityUser.id, profileId);
  } catch (error) {
    return await fail(PATH, error);
  }
  revalidatePath(PATH);
  return await succeed(PATH, 'Applicant profile deleted.');
}
