import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db';
import { hashToken } from '@/lib/auth/session';
import { appUrl } from '@/lib/auth/verification';
import { buildEmailChangeEmail, emailMode, sendEmail } from '@/lib/email';
import { assertCondition, assertFound } from '@/lib/domain/errors';

const EMAIL_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function requestEmailChange(
  userId: string,
  rawEmail: string,
): Promise<{ path?: string }> {
  const newEmail = rawEmail.trim().toLowerCase();
  assertCondition(EMAIL_PATTERN.test(newEmail), 'Enter a valid email address.');

  const user = assertFound(
    await prisma.user.findUnique({ where: { id: userId } }),
    'Account not found.',
  );
  assertCondition(newEmail !== user.email, 'That is already your email address.', 'invalid_state');

  const existing = await prisma.user.findUnique({ where: { email: newEmail } });
  assertCondition(!existing, 'That email is already used by another account.', 'conflict');

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + EMAIL_CHANGE_TTL_MS);

  // Only one pending email change per account.
  await prisma.emailChangeToken.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.emailChangeToken.create({
    data: { userId, newEmail, tokenHash: hashToken(token), expiresAt },
  });

  const path = `/verify-email-change/${token}`;
  await sendEmail({
    to: newEmail,
    ...buildEmailChangeEmail(user.name, newEmail, `${await appUrl()}${path}`),
  });

  return { path };
}

export type EmailChangeResult =
  { ok: true; email: string } | { ok: false; reason: 'invalid' | 'expired' | 'used' | 'taken' };

export async function verifyEmailChange(token: string): Promise<EmailChangeResult> {
  const record = await prisma.emailChangeToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!record) return { ok: false, reason: 'invalid' };
  if (record.usedAt) return { ok: false, reason: 'used' };
  if (record.expiresAt.getTime() <= Date.now()) return { ok: false, reason: 'expired' };

  const existing = await prisma.user.findUnique({ where: { email: record.newEmail } });
  if (existing && existing.id !== record.userId) {
    return { ok: false, reason: 'taken' };
  }

  await prisma.$transaction([
    prisma.emailChangeToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: record.userId },
      data: {
        email: record.newEmail,
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
      },
    }),
    // The old address may still be signed in elsewhere.
    prisma.session.deleteMany({ where: { userId: record.userId } }),
  ]);

  return { ok: true, email: record.newEmail };
}

/** Development helper: expose the link instead of requiring an inbox. */
export function shouldShowDevEmailChangeLink(): boolean {
  return process.env.NODE_ENV !== 'production' && emailMode() === 'console';
}
