'use server';

import { revalidatePath } from 'next/cache';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { decideApplication } from '@/lib/domain/applications';
import { fail, formValue, succeed } from '@/lib/actions/helpers';

async function decide(form: FormData, approved: boolean): Promise<void> {
  const { ownerUserId, user } = await requireVerifiedOwner();
  const applicationId = formValue(form, 'applicationId');

  try {
    await decideApplication({
      ownerUserId,
      applicationId,
      approved,
      note: formValue(form, 'note') || null,
      actorUserId: user.id,
    });
  } catch (error) {
    return await fail(`/applications/${applicationId}`, error);
  }

  revalidatePath('/applications');
  revalidatePath(`/applications/${applicationId}`);
  return await succeed(
    `/applications/${applicationId}`,
    approved ? 'Application approved and a draft lease was created.' : 'Application declined.',
  );
}

export async function approveApplicationAction(form: FormData): Promise<void> {
  await decide(form, true);
}

export async function declineApplicationAction(form: FormData): Promise<void> {
  await decide(form, false);
}
