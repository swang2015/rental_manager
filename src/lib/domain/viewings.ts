import { randomBytes, randomUUID } from 'node:crypto';
import type { SessionUser } from '@/lib/auth/session';
import { hashToken } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { hashPassword } from '@/lib/auth/password';
import { appUrl, sendVerificationEmail } from '@/lib/auth/verification';
import { buildAppointmentEmail, buildAppointmentCancelledEmail, sendEmail } from '@/lib/email';
import { assertCondition, assertFound } from '@/lib/domain/errors';

const TIME_ZONE = 'America/New_York';
const SLOT_MINUTES = 30;
/** Default public showing availability, before the owner blocks exceptions. */
const DEFAULT_AVAILABILITY_START_MINUTES = 7 * 60 + 30;
const DEFAULT_AVAILABILITY_END_MINUTES = 19 * 60 + 30;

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

function addDaysToDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function dateKeysBetween(startKey: string, endKey: string): string[] {
  const keys: string[] = [];
  for (let key = startKey; key <= endKey; key = addDaysToDateKey(key, 1)) {
    keys.push(key);
  }
  return keys;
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
    where: {
      archivedAt: null,
      type: 'RENTAL',
      verification: 'VERIFIED',
      showingsEnabled: true,
    },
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
  const now = new Date();
  await ensureViewingSlots(propertyId, now, new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000));

  return prisma.property.findFirst({
    where: {
      id: propertyId,
      archivedAt: null,
      verification: 'VERIFIED',
      showingsEnabled: true,
    },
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
      property: { verification: 'VERIFIED', showingsEnabled: true },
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

  const rows: {
    ownerUserId: string;
    propertyId: string;
    createdByUserId: string;
    startsAt: Date;
    endsAt: Date;
  }[] = [];
  const blocks = await prisma.showingBlock.findMany({
    where: {
      propertyId: property.id,
      startsAt: { lt: end },
      endsAt: { gt: start },
    },
    select: { startsAt: true, endsAt: true },
  });
  for (let at = start.getTime(); at < end.getTime(); at += SLOT_MINUTES * 60_000) {
    const slotEnd = at + SLOT_MINUTES * 60_000;
    const blocked = blocks.some(
      (block) => at < block.endsAt.getTime() && slotEnd > block.startsAt.getTime(),
    );
    if (blocked) continue;
    rows.push({
      ownerUserId: property.ownerUserId,
      propertyId: property.id,
      createdByUserId: input.createdByUserId,
      startsAt: new Date(at),
      endsAt: new Date(slotEnd),
    });
  }

  if (rows.length === 0) return 0;
  const result = await prisma.viewingSlot.createMany({ data: rows, skipDuplicates: true });
  return result.count;
}

/**
 * Materialises the default 30-minute showing slots for a date range, skipping
 * blocked ranges. Safe to call repeatedly: existing slots are left alone.
 */
export async function ensureViewingSlots(
  propertyId: string,
  rangeStart: Date,
  rangeEnd: Date,
): Promise<number> {
  if (rangeEnd.getTime() <= rangeStart.getTime()) return 0;

  const property = await prisma.property.findFirst({
    where: {
      id: propertyId,
      verification: 'VERIFIED',
      showingsEnabled: true,
      archivedAt: null,
      type: 'RENTAL',
    },
    select: { ownerUserId: true },
  });
  if (!property) return 0;

  const startKey = easternDateKey(rangeStart);
  const endKey = easternDateKey(new Date(rangeEnd.getTime() - 1));
  if (endKey < startKey) return 0;

  const blocks = await prisma.showingBlock.findMany({
    where: {
      propertyId,
      startsAt: { lt: rangeEnd },
      endsAt: { gt: rangeStart },
    },
    select: { startsAt: true, endsAt: true },
  });
  const events = await prisma.unitEvent.findMany({
    where: {
      propertyId,
      startsAt: { lt: rangeEnd },
      endsAt: { gt: rangeStart },
    },
    select: { startsAt: true, endsAt: true },
  });

  const now = Date.now();
  const existingOpen = await prisma.viewingSlot.findMany({
    where: {
      propertyId,
      status: 'OPEN',
      startsAt: { gte: new Date(now), lt: rangeEnd },
    },
    select: { id: true, startsAt: true },
  });
  const outOfWindow = existingOpen.filter((slot) => {
    const [hour, minute] = easternTimeKey(slot.startsAt).split(':').map(Number);
    const minutes = hour * 60 + minute;
    return (
      minutes < DEFAULT_AVAILABILITY_START_MINUTES || minutes >= DEFAULT_AVAILABILITY_END_MINUTES
    );
  });
  if (outOfWindow.length > 0) {
    await prisma.viewingSlot.deleteMany({
      where: { id: { in: outOfWindow.map((slot) => slot.id) } },
    });
  }

  const rows: {
    ownerUserId: string;
    propertyId: string;
    createdByUserId: string;
    startsAt: Date;
    endsAt: Date;
  }[] = [];

  for (const dateKey of dateKeysBetween(startKey, endKey)) {
    for (
      let minutes = DEFAULT_AVAILABILITY_START_MINUTES;
      minutes < DEFAULT_AVAILABILITY_END_MINUTES;
      minutes += SLOT_MINUTES
    ) {
      const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(
        minutes % 60,
      ).padStart(2, '0')}`;
      const startsAt = easternToUtc(dateKey, time);
      const endsAt = new Date(startsAt.getTime() + SLOT_MINUTES * 60_000);
      if (startsAt.getTime() <= now) continue;
      if (blocks.some((block) => startsAt < block.endsAt && endsAt > block.startsAt)) continue;
      if (events.some((event) => startsAt < event.endsAt && endsAt > event.startsAt)) continue;
      rows.push({
        ownerUserId: property.ownerUserId,
        propertyId,
        createdByUserId: property.ownerUserId,
        startsAt,
        endsAt,
      });
    }
  }

  if (rows.length === 0) return 0;
  const result = await prisma.viewingSlot.createMany({ data: rows, skipDuplicates: true });
  return result.count;
}

export async function removeOpenSlot(propertyId: string, slotId: string): Promise<void> {
  const result = await prisma.viewingSlot.deleteMany({
    where: { id: slotId, propertyId, status: 'OPEN' },
  });
  assertCondition(
    result.count === 1,
    'This slot cannot be removed. Booked showings must be cancelled first.',
    'invalid_state',
  );
}

export async function listSlotsInRange(propertyId: string, start: Date, end: Date) {
  return prisma.viewingSlot.findMany({
    where: {
      propertyId,
      startsAt: { gte: start, lt: end },
      status: { in: ['OPEN', 'BOOKED'] },
    },
    include: {
      appointments: {
        where: { status: 'BOOKED' },
        select: { id: true, name: true, email: true },
        take: 1,
      },
    },
    orderBy: { startsAt: 'asc' },
  });
}

export async function listShowingBlocks(propertyId: string, start: Date, end: Date) {
  return prisma.showingBlock.findMany({
    where: {
      propertyId,
      startsAt: { lt: end },
      endsAt: { gt: start },
    },
    orderBy: { startsAt: 'asc' },
  });
}

export async function createShowingBlock(input: {
  propertyId: string;
  createdByUserId: string;
  date: string;
  startTime: string;
  endTime: string;
  note?: string | null;
  recurrence?: 'NONE' | 'WEEKLY';
  repeatUntil?: string | null;
}): Promise<{ count: number; seriesId: string | null }> {
  assertCondition(/^\d{4}-\d{2}-\d{2}$/.test(input.date), 'Choose a date.');
  assertCondition(/^\d{2}:\d{2}$/.test(input.startTime), 'Choose a start time.');
  assertCondition(/^\d{2}:\d{2}$/.test(input.endTime), 'Choose an end time.');
  assertCondition(
    [input.startTime, input.endTime].every((time) => ['00', '30'].includes(time.split(':')[1])),
    'Blocked times must start on the hour or half hour.',
  );

  const property = assertFound(
    await prisma.property.findUnique({ where: { id: input.propertyId } }),
    'Property not found.',
  );
  assertCondition(
    property.verification === 'VERIFIED',
    'This property must be verified before showings can be blocked.',
    'invalid_state',
  );

  const recurrence = input.recurrence === 'WEEKLY' ? 'WEEKLY' : 'NONE';
  const seriesId = recurrence === 'WEEKLY' ? randomUUID() : null;
  let endDate = input.date;

  if (recurrence === 'WEEKLY') {
    assertCondition(
      !input.repeatUntil || /^\d{4}-\d{2}-\d{2}$/.test(input.repeatUntil),
      'Choose a valid repeat-until date.',
    );
    endDate = input.repeatUntil || addDaysToDateKey(input.date, 7 * 8 - 7);
    assertCondition(endDate >= input.date, 'The repeat-until date must be after the start date.');
    const cap = addDaysToDateKey(input.date, 7 * 52 - 7);
    if (endDate > cap) endDate = cap;
  }

  const dateKeys: string[] = [];
  for (let key = input.date; key <= endDate; key = addDaysToDateKey(key, 7)) {
    dateKeys.push(key);
  }
  assertCondition(dateKeys.length > 0, 'Choose a valid date.');

  const occurrences = dateKeys.map((dateKey) => {
    const startsAt = easternToUtc(dateKey, input.startTime);
    const endsAt = easternToUtc(dateKey, input.endTime);
    assertCondition(
      endsAt.getTime() > startsAt.getTime(),
      'The end time must be after the start time.',
    );
    return { dateKey, startsAt, endsAt };
  });

  for (const occurrence of occurrences) {
    const booked = await prisma.viewingSlot.findFirst({
      where: {
        propertyId: input.propertyId,
        status: 'BOOKED',
        startsAt: { lt: occurrence.endsAt },
        endsAt: { gt: occurrence.startsAt },
      },
      include: {
        appointments: { where: { status: 'BOOKED' }, select: { name: true }, take: 1 },
      },
    });
    assertCondition(
      !booked,
      booked?.appointments[0]
        ? `Cancel ${booked.appointments[0].name}'s showing on ${occurrence.dateKey} before blocking this time.`
        : `A booked showing is inside this time on ${occurrence.dateKey}. Cancel it before blocking.`,
      'invalid_state',
    );

    const overlapping = await prisma.showingBlock.findFirst({
      where: {
        propertyId: input.propertyId,
        startsAt: { lt: occurrence.endsAt },
        endsAt: { gt: occurrence.startsAt },
      },
    });
    assertCondition(
      !overlapping,
      `Part of this time is already blocked on ${occurrence.dateKey}.`,
      'conflict',
    );

    const eventOverlap = await prisma.unitEvent.findFirst({
      where: {
        propertyId: input.propertyId,
        startsAt: { lt: occurrence.endsAt },
        endsAt: { gt: occurrence.startsAt },
      },
    });
    assertCondition(
      !eventOverlap,
      `A unit event already covers this time on ${occurrence.dateKey}.`,
      'conflict',
    );
  }

  return prisma.$transaction(async (tx) => {
    for (const occurrence of occurrences) {
      await tx.viewingSlot.deleteMany({
        where: {
          propertyId: input.propertyId,
          status: 'OPEN',
          startsAt: { lt: occurrence.endsAt },
          endsAt: { gt: occurrence.startsAt },
        },
      });
    }

    await tx.showingBlock.createMany({
      data: occurrences.map((occurrence) => ({
        ownerUserId: property.ownerUserId,
        propertyId: input.propertyId,
        createdByUserId: input.createdByUserId,
        startsAt: occurrence.startsAt,
        endsAt: occurrence.endsAt,
        note: input.note?.trim() || null,
        recurrence,
        seriesId,
      })),
    });

    return { count: occurrences.length, seriesId };
  });
}

export async function removeShowingBlock(
  propertyId: string,
  blockId: string,
  allSeries = false,
): Promise<number> {
  const block = assertFound(
    await prisma.showingBlock.findFirst({
      where: { id: blockId, propertyId },
      select: { id: true, seriesId: true },
    }),
    'Blocked time not found.',
  );

  if (allSeries && block.seriesId) {
    const result = await prisma.showingBlock.deleteMany({
      where: { propertyId, seriesId: block.seriesId },
    });
    assertCondition(result.count > 0, 'Blocked time not found.', 'not_found');
    return result.count;
  }

  const result = await prisma.showingBlock.deleteMany({
    where: { id: blockId, propertyId },
  });
  assertCondition(result.count === 1, 'Blocked time not found.', 'not_found');
  return result.count;
}

export async function listSlots(propertyIds: string[]) {
  if (propertyIds.length === 0) return [];
  return prisma.viewingSlot.findMany({
    where: {
      propertyId: { in: propertyIds },
      startsAt: { gt: new Date() },
      status: { not: 'CANCELLED' },
    },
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
    where: {
      propertyId: { in: propertyIds },
      status: 'BOOKED',
      slot: { startsAt: { gt: new Date() } },
    },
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
    include: {
      property: { select: { id: true, name: true, addressLine1: true, city: true } },
      slot: true,
    },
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

export async function bookViewing(input: {
  slotId: string;
  name: string;
  email: string;
  password?: string;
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

  if (!user) {
    assertCondition(
      (input.password ?? '').length >= 8,
      'Choose a password with at least 8 characters.',
    );
    user = await prisma.user.create({
      data: {
        email,
        name: input.name.trim(),
        phone: input.phone?.trim() || null,
        passwordHash: await hashPassword(input.password!),
        status: 'PENDING',
      },
    });
  }

  const manage = newManageToken();

  const appointment = await prisma.$transaction(
    async (tx) => {
      const slot = assertFound(
        await tx.viewingSlot.findFirst({
          where: {
            id: input.slotId,
            status: 'OPEN',
            startsAt: { gt: new Date() },
            property: { verification: 'VERIFIED', showingsEnabled: true },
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
    },
    { isolationLevel: 'Serializable' },
  );

  const base = await appUrl();
  const manageUrl = `${base}/appointments/${manage.token}`;

  await sendEmail({
    to: email,
    ...buildAppointmentEmail({
      name: input.name.trim(),
      propertyName: appointment.propertyName,
      address: appointment.propertyAddress,
      startsAt: appointment.startsAt,
      manageUrl,
    }),
  });

  if (!user.emailVerifiedAt) {
    try {
      await sendVerificationEmail({ id: user.id, email: user.email, name: user.name });
    } catch (error) {
      console.error('[verification email] failed', error);
    }
  }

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
  assertCondition(
    appointment.status === 'BOOKED',
    'This appointment is no longer active.',
    'invalid_state',
  );

  const result = await prisma.$transaction(async (tx) => {
    const slot = assertFound(
      await tx.viewingSlot.findFirst({
        where: {
          id: newSlotId,
          propertyId: appointment.propertyId,
          status: 'OPEN',
          startsAt: { gt: new Date() },
          property: { verification: 'VERIFIED', showingsEnabled: true },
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
  assertCondition(
    appointment.status === 'BOOKED',
    'This appointment is no longer active.',
    'invalid_state',
  );

  await prisma.$transaction([
    prisma.viewingAppointment.update({
      where: { id: appointment.id },
      data: { status: 'CANCELLED' },
    }),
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
  assertCondition(
    record.expiresAt.getTime() > Date.now(),
    'This setup link has expired.',
    'invalid_state',
  );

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
    where: {
      propertyId,
      ...OPEN_SLOT,
      property: { verification: 'VERIFIED', showingsEnabled: true },
    },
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

export async function listCalendarSlots(propertyId: string, year: number, month: number) {
  const start = easternToUtc(`${year}-${String(month).padStart(2, '0')}-01`, '00:00');
  const nextMonth =
    month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const end = easternToUtc(nextMonth, '00:00');
  const now = new Date();

  return prisma.viewingSlot.findMany({
    where: {
      propertyId,
      status: 'OPEN',
      startsAt: { gte: start.getTime() < now.getTime() ? now : start, lt: end },
      property: {
        verification: 'VERIFIED',
        showingsEnabled: true,
        archivedAt: null,
        type: 'RENTAL',
      },
    },
    include: { property: { select: { id: true, name: true } } },
    orderBy: { startsAt: 'asc' },
  });
}

export function easternDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date);
}

/** Hour and minute in US Eastern, as HH:MM. */
export function easternTimeKey(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}
