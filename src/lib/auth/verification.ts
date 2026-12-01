import { randomBytes } from 'node:crypto';
import { headers } from 'next/headers';
import { prisma } from '@/lib/db';
import { hashToken } from '@/lib/auth/session';
import { buildVerificationEmail, emailMode, sendEmail } from '@/lib/email';

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export async function appUrl(): Promise<string> {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;

  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? 'localhost:3000';
  const protocol =
    headerStore.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${protocol}://${host}`;
}

export async function sendVerificationEmail(user: {
  id: string;
  email: string;
  name: string;
}): Promise<{ link: string; path: string }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);

  // Only one outstanding link per account.
  await prisma.emailVerification.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.emailVerification.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
  });

  const path = `/verify-email/${token}`;
  const link = `${await appUrl()}${path}`;
  await sendEmail({ to: user.email, ...buildVerificationEmail(user.name, link) });

  return { link, path };
}

export type VerifyResult =
  { ok: true; userId: string } | { ok: false; reason: 'invalid' | 'expired' | 'used' };

export async function verifyEmailToken(token: string): Promise<VerifyResult> {
  const record = await prisma.emailVerification.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!record) return { ok: false, reason: 'invalid' };
  if (record.usedAt) return { ok: false, reason: 'used' };
  if (record.expiresAt.getTime() <= Date.now()) return { ok: false, reason: 'expired' };

  await prisma.$transaction([
    prisma.emailVerification.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date(), status: 'ACTIVE' },
    }),
  ]);

  return { ok: true, userId: record.userId };
}

/** Development helper: expose the link instead of requiring an inbox. */
export function shouldShowDevVerificationLink(): boolean {
  return process.env.NODE_ENV !== 'production' && emailMode() === 'console';
}
