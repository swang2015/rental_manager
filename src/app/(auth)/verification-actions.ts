'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { sendVerificationEmail, shouldShowDevVerificationLink } from '@/lib/auth/verification';
import { formValue } from '@/lib/actions/helpers';

export async function resendVerificationAction(form: FormData): Promise<void> {
  const email = formValue(form, 'email').toLowerCase();
  const params = new URLSearchParams({ email });

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerifiedAt) {
      const { path } = await sendVerificationEmail(user);
      if (shouldShowDevVerificationLink()) params.set('link', path);
      params.set('ok', 'A new verification link is on its way.');
    } else {
      params.set('ok', 'If that account needs verification, a new link is on its way.');
    }
  } catch {
    params.set('error', 'Could not send the email. Try again in a moment.');
  }

  redirect(`/check-email?${params.toString()}`);
}
