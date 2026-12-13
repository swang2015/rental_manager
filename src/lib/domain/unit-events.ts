import { prisma } from '@/lib/db';
import { assertCondition, assertFound } from '@/lib/domain/errors';
import { easternToUtc } from '@/lib/domain/viewings';

export async function listUnitEvents(propertyId: string, start: Date, end: Date) {
  return prisma.unitEvent.findMany({
    where: {
      propertyId,
      startsAt: { lt: end },
      endsAt: { gt: start },
    },
    include: { unit: { select: { id: true, label: true } } },
    orderBy: { startsAt: 'asc' },
  });
}

export async function createUnitEvent(input: {
  propertyId: string;
  unitId?: string | null;
  createdByUserId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  note?: string | null;
}) {
  assertCondition(input.title.trim().length > 0, 'Give this event a title.');
  assertCondition(/^\d{4}-\d{2}-\d{2}$/.test(input.date), 'Choose a date.');
  assertCondition(/^\d{2}:\d{2}$/.test(input.startTime), 'Choose a start time.');
  assertCondition(/^\d{2}:\d{2}$/.test(input.endTime), 'Choose an end time.');
  assertCondition(
    [input.startTime, input.endTime].every((time) => ['00', '30'].includes(time.split(':')[1])),
    'Event times must start on the hour or half hour.',
  );

  const property = assertFound(
    await prisma.property.findUnique({ where: { id: input.propertyId } }),
    'Property not found.',
  );
  assertCondition(
    property.type === 'RENTAL',
    'Events can only be added to rental units.',
    'invalid_state',
  );

  let unitId: string | null = null;
  if (input.unitId) {
    const unit = assertFound(
      await prisma.unit.findFirst({
        where: { id: input.unitId, propertyId: input.propertyId },
        select: { id: true },
      }),
      'Unit not found.',
    );
    unitId = unit.id;
  }

  const startsAt = easternToUtc(input.date, input.startTime);
  const endsAt = easternToUtc(input.date, input.endTime);
  assertCondition(
    endsAt.getTime() > startsAt.getTime(),
    'The end time must be after the start time.',
  );

  const booked = await prisma.viewingSlot.findFirst({
    where: {
      propertyId: input.propertyId,
      status: 'BOOKED',
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    include: {
      appointments: { where: { status: 'BOOKED' }, select: { name: true }, take: 1 },
    },
  });
  assertCondition(
    !booked,
    booked?.appointments[0]
      ? `Cancel ${booked.appointments[0].name}'s showing before adding this event.`
      : 'A booked showing is inside this time. Cancel it before adding the event.',
    'invalid_state',
  );

  const block = await prisma.showingBlock.findFirst({
    where: {
      propertyId: input.propertyId,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
  });
  assertCondition(!block, 'That time is already blocked.', 'conflict');

  const event = await prisma.unitEvent.findFirst({
    where: {
      propertyId: input.propertyId,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
  });
  assertCondition(!event, 'Another event already covers that time.', 'conflict');

  return prisma.$transaction(async (tx) => {
    await tx.viewingSlot.deleteMany({
      where: {
        propertyId: input.propertyId,
        status: 'OPEN',
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
    });

    return tx.unitEvent.create({
      data: {
        ownerUserId: property.ownerUserId,
        propertyId: input.propertyId,
        unitId,
        createdByUserId: input.createdByUserId,
        title: input.title.trim(),
        startsAt,
        endsAt,
        note: input.note?.trim() || null,
      },
      include: { unit: { select: { id: true, label: true } } },
    });
  });
}

export async function removeUnitEvent(propertyId: string, eventId: string): Promise<void> {
  const result = await prisma.unitEvent.deleteMany({
    where: { id: eventId, propertyId },
  });
  assertCondition(result.count === 1, 'Event not found.', 'not_found');
}
