import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db';
import { hashPassword } from '@/lib/auth/password';
import { hashToken } from '@/lib/auth/session';
import { appUrl } from '@/lib/auth/verification';
import { buildPasswordResetEmail, emailMode, sendEmail } from '@/lib/email';
import { assertCondition } from '@/lib/domain/errors';

const RESET_TTL_MS = 60 * 60 * 1000;

export async function requestPasswordReset(rawEmail: string): Promise<{ path?: string }> {
  const email = rawEmail.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status === 'DISABLED') return {};

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + RESET_TTL_MS);

  // Only one outstanding reset link per account.
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
  });

  const path = `/reset-password/${token}`;
  await sendEmail({
    to: user.email,
    ...buildPasswordResetEmail(user.name, `${await appUrl()}${path}`),
  });

  return { path };
}

export async function getPasswordResetUser(token: string) {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) return null;
  return record.user;
}

export async function resetPassword(token: string, password: string): Promise<void> {
  assertCondition(password.length >= 8, 'Use at least 8 characters for the password.');

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  assertCondition(record !== null, 'This reset link is not valid.', 'invalid_state');
  assertCondition(!record.usedAt, 'This reset link was already used.', 'invalid_state');
  assertCondition(
    record.expiresAt.getTime() > Date.now(),
    'This reset link has expired. Request a new one.',
    'invalid_state',
  );

  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    }),
    // A password reset signs out every existing browser.
    prisma.session.deleteMany({ where: { userId: record.userId } }),
  ]);
}

/** Development helper: expose the link instead of requiring an inbox. */
export function shouldShowDevResetLink(): boolean {
  return process.env.NODE_ENV !== 'production' && emailMode() === 'console';
}
