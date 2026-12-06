import { randomBytes } from 'node:crypto';
import type { SessionUser } from '@/lib/auth/session';
import { hashToken } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { hashPassword } from '@/lib/auth/password';
import { appUrl } from '@/lib/auth/verification';
import { buildAppointmentEmail, buildAppointmentCancelledEmail, sendEmail } from '@/lib/email';
import { assertCondition, assertFound } from '@/lib/domain/errors';

const TIME_ZONE = 'America/New_York';
const SLOT_MINUTES = 30;
const SETUP_TTL_MS = 24 * 60 * 60 * 1000;

function partsInZone(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  };
}

/** Converts a date + time entered as US Eastern into a UTC Date. */
export function easternToUtc(date: string, time: string): Date {
  const naive = new Date(`${date}T${time}:00Z`);
  const parts = partsInZone(naive);
  const inZone = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return new Date(naive.getTime() + (naive.getTime() - inZone));
}

export function formatSlotLabel(startsAt: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(startsAt);
}

export function formatSlotDay(startsAt: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(startsAt);
}

export function slotTimeLabel(startsAt: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
  }).format(startsAt);
}

const OPEN_SLOT = {
  status: 'OPEN' as const,
  startsAt: { gt: new Date() },
};

export async function listPublishedProperties() {
  return prisma.property.findMany({
    where: { published: true, archivedAt: null, type: 'RENTAL', verification: 'VERIFIED' },
    include: {
      owner: { select: { name: true } },
      units: { where: { archivedAt: null }, orderBy: { label: 'asc' } },
      viewings: {
        where: OPEN_SLOT,
        orderBy: { startsAt: 'asc' },
        take: 3,
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getPublishedProperty(propertyId: string) {
  return prisma.property.findFirst({
    where: { id: propertyId, published: true, archivedAt: null, verification: 'VERIFIED' },
    include: {
      owner: { select: { name: true, email: true } },
      units: { where: { archivedAt: null }, orderBy: { label: 'asc' } },
      viewings: {
        where: OPEN_SLOT,
        orderBy: { startsAt: 'asc' },
        take: 40,
      },
    },
  });
}

export async function getSlotForBooking(slotId: string) {
  return prisma.viewingSlot.findFirst({
    where: {
      id: slotId,
      ...OPEN_SLOT,
      property: { verification: 'VERIFIED', published: true },
    },
    include: {
      property: { include: { owner: { select: { name: true } } } },
    },
  });
}

export async function assertCanManageProperty(
  user: SessionUser,
  propertyId: string,
): Promise<void> {
  const property = await prisma.property.findUnique({ where: { id: propertyId } });
  const found = assertFound(property, 'Property not found.');
  const allowed =
    user.isSuperAdmin ||
    user.roles.some((role) => role.role === 'ADMIN') ||
    found.ownerUserId === user.id ||
    found.realtorUserId === user.id;
  assertCondition(allowed, 'You cannot manage viewings for this property.', 'forbidden');
}

export async function createViewingSlots(input: {
  propertyId: string;
  date: string;
  startTime: string;
  endTime: string;
  createdByUserId: string;
}): Promise<number> {
  assertCondition(/^\d{4}-\d{2}-\d{2}$/.test(input.date), 'Choose a date.');
  assertCondition(/^\d{2}:\d{2}$/.test(input.startTime), 'Choose a start time.');
  assertCondition(/^\d{2}:\d{2}$/.test(input.endTime), 'Choose an end time.');
  assertCondition(
    [input.startTime, input.endTime].every((time) => ['00', '30'].includes(time.split(':')[1])),
    'Slots must start on the hour or half hour.',
  );

  const property = assertFound(
    await prisma.property.findUnique({ where: { id: input.propertyId } }),
    'Property not found.',
  );
  assertCondition(
    property.verification === 'VERIFIED',
    'This property must be verified before viewings can be scheduled.',
    'invalid_state',
  );

  const start = easternToUtc(input.date, input.startTime);
  const end = easternToUtc(input.date, input.endTime);
  assertCondition(end.getTime() > start.getTime(), 'The end time must be after the start time.');
  assertCondition(
    (end.getTime() - start.getTime()) % (SLOT_MINUTES * 60_000) === 0,
    'Use 30-minute increments.',
  );

  const rows: { ownerUserId: string; propertyId: string; createdByUserId: string; startsAt: Date; endsAt: Date }[] = [];
  for (let at = start.getTime(); at < end.getTime(); at += SLOT_MINUTES * 60_000) {
    rows.push({
      ownerUserId: property.ownerUserId,
      propertyId: property.id,
      createdByUserId: input.createdByUserId,
      startsAt: new Date(at),
      endsAt: new Date(at + SLOT_MINUTES * 60_000),
    });
  }

  const result = await prisma.viewingSlot.createMany({ data: rows, skipDuplicates: true });
  return result.count;
}

export async function listSlots(propertyIds: string[]) {
  if (propertyIds.length === 0) return [];
  return prisma.viewingSlot.findMany({
    where: { propertyId: { in: propertyIds }, startsAt: { gt: new Date() }, status: { not: 'CANCELLED' } },
    include: {
      property: { select: { id: true, name: true, addressLine1: true } },
      appointments: {
        where: { status: 'BOOKED' },
        select: { id: true, name: true, email: true, status: true },
        take: 1,
      },
    },
    orderBy: { startsAt: 'asc' },
    take: 100,
  });
}

export async function listAppointmentsForProperties(propertyIds: string[]) {
  if (propertyIds.length === 0) return [];
  return prisma.viewingAppointment.findMany({
    where: { propertyId: { in: propertyIds }, status: 'BOOKED', slot: { startsAt: { gt: new Date() } } },
    include: {
      property: { select: { id: true, name: true } },
      slot: true,
    },
    orderBy: { slot: { startsAt: 'asc' } },
  });
}

export async function listAppointmentsForUser(userId: string) {
  return prisma.viewingAppointment.findMany({
    where: { userId },
    include: { property: { select: { id: true, name: true, addressLine1: true, city: true } }, slot: true },
    orderBy: { slot: { startsAt: 'asc' } },
  });
}

export async function getAppointmentByToken(token: string) {
  return prisma.viewingAppointment.findUnique({
    where: { manageTokenHash: hashToken(token) },
    include: {
      property: { select: { id: true, name: true, addressLine1: true, city: true, region: true } },
      slot: true,
    },
  });
}

function newManageToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString('base64url');
  return { token, hash: hashToken(token) };
}

async function setupTokenFor(userId: string): Promise<string> {
  const token = randomBytes(24).toString('base64url');
  await prisma.accountSetupToken.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.accountSetupToken.create({
    data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + SETUP_TTL_MS) },
  });
  return token;
}

export async function bookViewing(input: {
  slotId: string;
  name: string;
  email: string;
  phone?: string | null;
  notes?: string | null;
  userId?: string | null;
}) {
  const email = input.email.trim().toLowerCase();
  assertCondition(input.name.trim().length > 0, 'Your name is required.');
  assertCondition(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), 'Enter a valid email address.');

  let user = input.userId
    ? await prisma.user.findUnique({ where: { id: input.userId } })
    : await prisma.user.findUnique({ where: { email } });

  let setupToken: string | null = null;
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: input.name.trim(),
        phone: input.phone?.trim() || null,
        passwordHash: await hashPassword(randomBytes(24).toString('base64url')),
        status: 'PENDING',
        roles: { create: { role: 'TENANT' } },
      },
    });
  }
  if (!user.emailVerifiedAt) {
    setupToken = await setupTokenFor(user.id);
  }

  const manage = newManageToken();

  const appointment = await prisma.$transaction(async (tx) => {
    const slot = assertFound(
      await tx.viewingSlot.findFirst({
        where: {
          id: input.slotId,
          status: 'OPEN',
          startsAt: { gt: new Date() },
          property: { verification: 'VERIFIED', published: true },
        },
        include: { property: true },
      }),
      'That viewing time is no longer available.',
    );

    const created = await tx.viewingAppointment.create({
      data: {
        ownerUserId: slot.ownerUserId,
        propertyId: slot.propertyId,
        slotId: slot.id,
        userId: user!.id,
        name: input.name.trim(),
        email,
        phone: input.phone?.trim() || null,
        notes: input.notes?.trim() || null,
        manageTokenHash: manage.hash,
      },
    });
    await tx.viewingSlot.update({ where: { id: slot.id }, data: { status: 'BOOKED' } });
    return {
      appointment: created,
      propertyName: slot.property.name,
      propertyAddress: slot.property.addressLine1,
      propertyId: slot.propertyId,
      startsAt: slot.startsAt,
    };
  }, { isolationLevel: 'Serializable' });

  const base = await appUrl();
  const manageUrl = `${base}/appointments/${manage.token}`;
  const setupUrl = setupToken ? `${base}/setup-account/${setupToken}` : undefined;

  await sendEmail({
    to: email,
    ...buildAppointmentEmail({
      name: input.name.trim(),
      propertyName: appointment.propertyName,
      address: appointment.propertyAddress,
      startsAt: appointment.startsAt,
      manageUrl,
      setupUrl,
    }),
  });

  return { manageToken: manage.token, appointmentId: appointment.appointment.id };
}

async function getAppointmentBySlotToken(token: string) {
  return prisma.viewingAppointment.findUnique({
    where: { manageTokenHash: hashToken(token) },
    include: { slot: true, property: true },
  });
}

export async function rescheduleAppointment(token: string, newSlotId: string) {
  const appointment = assertFound(
    await getAppointmentBySlotToken(token),
    'This appointment link is not valid.',
  );
  assertCondition(appointment.status === 'BOOKED', 'This appointment is no longer active.', 'invalid_state');

  const result = await prisma.$transaction(async (tx) => {
    const slot = assertFound(
      await tx.viewingSlot.findFirst({
        where: {
          id: newSlotId,
          propertyId: appointment.propertyId,
          status: 'OPEN',
          startsAt: { gt: new Date() },
          property: { verification: 'VERIFIED', published: true },
        },
      }),
      'That viewing time is no longer available.',
    );

    await tx.viewingSlot.update({ where: { id: appointment.slotId }, data: { status: 'OPEN' } });
    await tx.viewingSlot.update({ where: { id: slot.id }, data: { status: 'BOOKED' } });
    return tx.viewingAppointment.update({
      where: { id: appointment.id },
      data: { slotId: slot.id },
      include: { property: true, slot: true },
    });
  });

  const base = await appUrl();
  await sendEmail({
    to: result.email,
    ...buildAppointmentEmail({
      name: result.name,
      propertyName: result.property.name,
      address: result.property.addressLine1,
      startsAt: result.slot.startsAt,
      manageUrl: `${base}/appointments/${token}`,
      rescheduled: true,
    }),
  });

  return result;
}

export async function cancelAppointment(token: string) {
  const appointment = assertFound(
    await getAppointmentBySlotToken(token),
    'This appointment link is not valid.',
  );
  assertCondition(appointment.status === 'BOOKED', 'This appointment is no longer active.', 'invalid_state');

  await prisma.$transaction([
    prisma.viewingAppointment.update({ where: { id: appointment.id }, data: { status: 'CANCELLED' } }),
    prisma.viewingSlot.update({ where: { id: appointment.slotId }, data: { status: 'OPEN' } }),
  ]);

  await sendEmail({
    to: appointment.email,
    ...buildAppointmentCancelledEmail({
      name: appointment.name,
      propertyName: appointment.property.name,
      startsAt: appointment.slot.startsAt,
    }),
  });
}

export async function completeAccountSetup(token: string, password: string): Promise<string> {
  assertCondition(password.length >= 8, 'Use at least 8 characters for the password.');
  const record = assertFound(
    await prisma.accountSetupToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    }),
    'This setup link is not valid.',
  );
  assertCondition(!record.usedAt, 'This setup link was already used.', 'invalid_state');
  assertCondition(record.expiresAt.getTime() > Date.now(), 'This setup link has expired.', 'invalid_state');

  const userId = record.userId;
  await prisma.$transaction([
    prisma.accountSetupToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(password),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      },
    }),
  ]);

  return userId;
}

export async function getSetupUser(token: string) {
  const record = await prisma.accountSetupToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { email: true, name: true } } },
  });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) return null;
  return record.user;
}


export async function listOpenSlotsForProperty(propertyId: string) {
  return prisma.viewingSlot.findMany({
    where: { propertyId, ...OPEN_SLOT },
    orderBy: { startsAt: 'asc' },
    take: 50,
  });
}

export async function listRealtorProperties(realtorUserId: string) {
  return prisma.property.findMany({
    where: { realtorUserId, archivedAt: null, verification: 'VERIFIED' },
    include: { owner: { select: { name: true } } },
    orderBy: { name: 'asc' },
  });
}

export async function listRealtors() {
  return prisma.user.findMany({
    where: { status: 'ACTIVE', roles: { some: { role: 'REALTOR' } } },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
  });
}
