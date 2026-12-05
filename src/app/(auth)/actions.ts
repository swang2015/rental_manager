'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { createSession, getSessionUser, homePathForUser } from '@/lib/auth/session';
import { acceptInvitation } from '@/lib/auth/invitations';
import { sendVerificationEmail, shouldShowDevVerificationLink } from '@/lib/auth/verification';
import { checkLoginAllowed, clearLoginFailures, recordLoginFailure } from '@/lib/auth/rate-limit';
import { fail, formValue } from '@/lib/actions/helpers';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DEFAULT_TIMEZONE = 'America/New_York';

export async function signUpAction(form: FormData): Promise<void> {
  const name = formValue(form, 'name');
  const email = formValue(form, 'email').toLowerCase();
  const password = formValue(form, 'password');
  const phone = formValue(form, 'phone') || null;

  let destination = '/onboarding';
  let userId = '';
  let firstAccount = false;

  try {
    if (name.length === 0) throw new Error('Your name is required.');
    if (!EMAIL_PATTERN.test(email)) throw new Error('Enter a valid email address.');
    if (password.length < 8) throw new Error('Use at least 8 characters for the password.');

    const passwordHash = await hashPassword(password);

    await prisma.$transaction(
      async (tx) => {
        const existing = await tx.user.findUnique({ where: { email } });
        if (existing)
          throw new Error('An account with that email already exists. Sign in instead.');

        const users = await tx.user.count();

        // The very first account bootstraps the platform and is trusted.
        if (users === 0) {
          const admin = await tx.user.create({
            data: {
              name,
              email,
              passwordHash,
              timezone: DEFAULT_TIMEZONE,
              isSuperAdmin: true,
              status: 'ACTIVE',
              emailVerifiedAt: new Date(),
            },
          });
          userId = admin.id;
          firstAccount = true;
          destination = '/admin';
          return;
        }

        // Every later account starts as an unverified tenant.
        const account = await tx.user.create({
          data: {
            name,
            email,
            passwordHash,
            phone,
            timezone: DEFAULT_TIMEZONE,
            status: 'PENDING',
            roles: { create: { role: 'TENANT' } },
          },
        });
        userId = account.id;
      },
      { isolationLevel: 'Serializable' },
    );

    if (firstAccount) {
      await createSession(userId);
      destination = '/admin';
    } else {
      const account = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { id: true, email: true, name: true },
      });
      const { path } = await sendVerificationEmail(account);

      const params = new URLSearchParams({ email });
      if (shouldShowDevVerificationLink()) params.set('link', path);
      destination = `/check-email?${params.toString()}`;
    }
  } catch (error) {
    return await fail('/sign-up', error);
  }

  redirect(destination);
}

export async function signInAction(form: FormData): Promise<void> {
  const email = formValue(form, 'email').toLowerCase();
  const password = formValue(form, 'password');
  const returnTo = formValue(form, 'returnTo') || '/';

  const limit = checkLoginAllowed(email);
  if (!limit.allowed) {
    return await fail(
      '/sign-in',
      new Error(`Too many attempts. Try again in ${limit.retryAfterSeconds} seconds.`),
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const valid =
    user && user.status !== 'DISABLED' ? await verifyPassword(user.passwordHash, password) : false;

  if (!user || !valid) {
    recordLoginFailure(email);
    return await fail('/sign-in', new Error('The email or password is incorrect.'), { returnTo });
  }

  if (!user.emailVerifiedAt) {
    return await fail(
      '/sign-in',
      new Error(
        'Verify your email address before signing in. Use the link we sent, or request a new one.',
      ),
      { returnTo },
    );
  }

  clearLoginFailures(email);
  await createSession(user.id);

  const sessionUser = await getSessionUser();
  redirect(returnTo !== '/' ? returnTo : sessionUser ? homePathForUser(sessionUser) : '/');
}

export async function acceptInvitationAction(form: FormData): Promise<void> {
  const token = formValue(form, 'token');
  const name = formValue(form, 'name');
  const password = formValue(form, 'password');

  let result: { userId: string; homePath: string };
  try {
    result = await acceptInvitation({ token, name, password });
  } catch (error) {
    return await fail(`/accept-invitation/${token}`, error);
  }

  await createSession(result.userId);
  redirect(result.homePath);
}
