import { prisma } from '@/lib/db';
import { assertCondition } from '@/lib/domain/errors';

export async function updateAccountProfile(input: {
  userId: string;
  name: string;
  phone: string;
  timezone: string;
}) {
  assertCondition(input.name.trim().length > 0, 'Your name is required.');
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: input.timezone });
  } catch {
    throw new Error('Enter a valid IANA timezone, such as America/New_York.');
  }

  return prisma.user.update({
    where: { id: input.userId },
    data: {
      name: input.name.trim(),
      phone: input.phone.trim() || null,
      timezone: input.timezone,
    },
  });
}
