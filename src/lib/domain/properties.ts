import type { ScopedDb } from '@/lib/db/scoped';
import { DomainError, assertCondition, assertFound } from '@/lib/domain/errors';
import { ensureViewingSlots } from '@/lib/domain/viewings';

export type PropertyInput = {
  type?: 'RENTAL' | 'RESIDENCE';
  description?: string | null;
  published?: boolean;
  realtorUserId?: string | null;
  bedrooms?: number;
  bathrooms?: number;
  rentAmountCents?: number;
  petsAllowed?: boolean;
  photoUrls?: string[];
  videoUrl?: string | null;
  name: string;
  addressLine1: string;
  city: string;
  region: string;
  postalCode: string;
  notes?: string | null;
};

export type UnitInput = {
  label: string;
  bedrooms: number;
  bathrooms: number;
  rentAmountCents: number;
};

export async function listProperties(
  db: ScopedDb,
  options: { archived?: boolean; search?: string; type?: 'RENTAL' | 'RESIDENCE' } = {},
) {
  const search = options.search?.trim();
  const properties = await db.property.findMany({
    where: {
      archivedAt: options.archived ? { not: null } : null,
      ...(options.type ? { type: options.type } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { addressLine1: { contains: search, mode: 'insensitive' } },
              { city: { contains: search, mode: 'insensitive' } },
              { postalCode: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: { _count: { select: { units: true } } },
    orderBy: { name: 'asc' },
  });

  const grouped = await db.unit.groupBy({
    by: ['propertyId', 'status'],
    where: { archivedAt: null },
    _count: { _all: true },
  });
  const occupiedByProperty = new Map<string, number>();
  const offMarketByProperty = new Map<string, number>();
  for (const row of grouped) {
    if (row.status === 'OCCUPIED') {
      occupiedByProperty.set(row.propertyId, row._count._all);
    } else if (row.status === 'OFF_MARKET') {
      offMarketByProperty.set(row.propertyId, row._count._all);
    }
  }

  return properties.map((property) => ({
    ...property,
    occupiedUnits: occupiedByProperty.get(property.id) ?? 0,
    offMarketUnits: offMarketByProperty.get(property.id) ?? 0,
  }));
}

export async function getProperty(db: ScopedDb, propertyId: string) {
  return db.property.findFirst({
    where: { id: propertyId },
    include: {
      units: {
        where: { archivedAt: null },
        orderBy: { label: 'asc' },
        include: {
          leases: {
            where: { status: 'ACTIVE' },
            include: { tenant: true },
            take: 1,
          },
        },
      },
    },
  });
}

function propertyLabel(input: PropertyInput): string {
  const label =
    input.name.trim() ||
    [input.addressLine1.trim(), input.city.trim()].filter(Boolean).join(', ') ||
    'Rental property';
  assertCondition(label.length <= 80, 'Keep the property alias under 80 characters.');
  return label;
}

export async function createProperty(db: ScopedDb, ownerUserId: string, input: PropertyInput) {
  assertCondition(input.addressLine1.trim().length > 0, 'Street address is required.');
  const label = propertyLabel(input);
  const bedrooms = Math.max(0, Math.trunc(input.bedrooms ?? 1));
  const bathrooms = Math.max(0, input.bathrooms ?? 1);
  const rentAmountCents = Math.max(0, Math.trunc(input.rentAmountCents ?? 0));

  return db.$transaction(async (tx) => {
    const property = await tx.property.create({
      data: {
        ownerUserId,
        type: 'RENTAL',
        description: input.description?.trim() || null,
        bedrooms,
        bathrooms,
        rentAmountCents,
        petsAllowed: input.petsAllowed ?? false,
        photoUrls: input.photoUrls ?? [],
        videoUrl: input.videoUrl?.trim() || null,
        published: input.published ?? false,
        realtorUserId: input.realtorUserId || null,
        name: label,
        addressLine1: input.addressLine1.trim(),
        city: input.city.trim(),
        region: input.region.trim(),
        postalCode: input.postalCode.trim(),
        notes: label,
      },
    });

    await tx.unit.create({
      data: {
        ownerUserId,
        propertyId: property.id,
        label: 'Main',
        bedrooms,
        bathrooms,
        rentAmountCents,
        status: 'AVAILABLE',
      },
    });

    return property;
  });
}

export async function updateProperty(db: ScopedDb, propertyId: string, input: PropertyInput) {
  const property = assertFound(await getProperty(db, propertyId), 'Property not found.');
  assertCondition(
    property.archivedAt === null,
    'Archived properties cannot be edited.',
    'invalid_state',
  );
  assertCondition(
    property.type === 'RENTAL',
    'Self-occupied properties are managed separately.',
    'invalid_state',
  );
  if (input.published) {
    assertCondition(
      property.verification === 'VERIFIED',
      'This property must be verified before it can be published.',
      'invalid_state',
    );
    const units = await db.unit.count({ where: { propertyId, archivedAt: null } });
    assertCondition(
      units > 0,
      'Add at least one unit before publishing this listing.',
      'invalid_state',
    );
  }
  const label = propertyLabel(input);
  const result = await db.property.updateMany({
    where: { id: propertyId },
    data: {
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.published !== undefined ? { published: input.published } : {}),
      ...(input.realtorUserId !== undefined ? { realtorUserId: input.realtorUserId || null } : {}),
      ...(input.bedrooms !== undefined
        ? { bedrooms: Math.max(0, Math.trunc(input.bedrooms)) }
        : {}),
      ...(input.bathrooms !== undefined ? { bathrooms: Math.max(0, input.bathrooms) } : {}),
      ...(input.rentAmountCents !== undefined
        ? { rentAmountCents: Math.max(0, Math.trunc(input.rentAmountCents)) }
        : {}),
      ...(input.petsAllowed !== undefined ? { petsAllowed: input.petsAllowed } : {}),
      ...(input.photoUrls !== undefined ? { photoUrls: input.photoUrls } : {}),
      ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl?.trim() || null } : {}),
      name: label,
      addressLine1: input.addressLine1.trim(),
      city: input.city.trim(),
      region: input.region.trim(),
      postalCode: input.postalCode.trim(),
      notes: label,
    },
  });
  assertCondition(result.count === 1, 'Property not found.', 'not_found');

  const unit = await db.unit.findFirst({
    where: { propertyId },
    orderBy: { createdAt: 'asc' },
  });
  const unitData = {
    ...(input.bedrooms !== undefined ? { bedrooms: Math.max(0, Math.trunc(input.bedrooms)) } : {}),
    ...(input.bathrooms !== undefined ? { bathrooms: Math.max(0, input.bathrooms) } : {}),
    ...(input.rentAmountCents !== undefined
      ? { rentAmountCents: Math.max(0, Math.trunc(input.rentAmountCents)) }
      : {}),
  };
  if (unit) {
    if (Object.keys(unitData).length > 0) {
      await db.unit.updateMany({ where: { id: unit.id }, data: unitData });
    }
  } else {
    await db.unit.create({
      data: {
        ownerUserId: property.ownerUserId,
        propertyId,
        label: 'Main',
        bedrooms: input.bedrooms ?? property.bedrooms,
        bathrooms: input.bathrooms ?? property.bathrooms,
        rentAmountCents: input.rentAmountCents ?? property.rentAmountCents,
        status: 'AVAILABLE',
      },
    });
  }
}

export async function setShowingsEnabled(db: ScopedDb, propertyId: string, enabled: boolean) {
  const property = assertFound(await getProperty(db, propertyId), 'Property not found.');
  assertCondition(
    property.archivedAt === null,
    'Archived properties cannot be changed.',
    'invalid_state',
  );
  if (enabled) {
    assertCondition(
      property.verification === 'VERIFIED',
      'This property must be verified before its showing calendar can be made public.',
      'invalid_state',
    );
  }
  const result = await db.property.updateMany({
    where: { id: propertyId },
    data: { showingsEnabled: enabled },
  });
  assertCondition(result.count === 1, 'Property not found.', 'not_found');

  if (enabled) {
    const start = new Date();
    const end = new Date(start.getTime() + 60 * 24 * 60 * 60 * 1000);
    await ensureViewingSlots(propertyId, start, end);
  }
}

export async function archiveProperty(db: ScopedDb, propertyId: string) {
  const activeLeases = await db.lease.count({
    where: { unit: { propertyId }, status: 'ACTIVE' },
  });
  assertCondition(
    activeLeases === 0,
    'End active leases before archiving this property.',
    'invalid_state',
  );
  const result = await db.property.updateMany({
    where: { id: propertyId, archivedAt: null },
    data: { archivedAt: new Date() },
  });
  assertCondition(result.count === 1, 'Property not found or already archived.', 'not_found');
}

export async function listUnits(
  db: ScopedDb,
  options: {
    propertyId?: string;
    status?: string;
    search?: string;
    includeArchived?: boolean;
  } = {},
) {
  const search = options.search?.trim();
  return db.unit.findMany({
    where: {
      ...(options.includeArchived ? {} : { archivedAt: null }),
      ...(options.propertyId ? { propertyId: options.propertyId } : {}),
      ...(options.status
        ? { status: options.status as 'AVAILABLE' | 'OCCUPIED' | 'OFF_MARKET' }
        : {}),
      ...(search
        ? {
            OR: [
              { label: { contains: search, mode: 'insensitive' } },
              { property: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    include: {
      property: true,
      leases: {
        where: { status: 'ACTIVE' },
        include: { tenant: true },
        take: 1,
      },
    },
    orderBy: [{ property: { name: 'asc' } }, { label: 'asc' }],
  });
}

export async function createUnit(
  db: ScopedDb,
  ownerUserId: string,
  propertyId: string,
  input: UnitInput,
) {
  const property = assertFound(await getProperty(db, propertyId), 'Property not found.');
  assertCondition(
    property.archivedAt === null,
    'Cannot add units to an archived property.',
    'invalid_state',
  );
  assertCondition(input.label.trim().length > 0, 'Unit label is required.');
  assertCondition(input.bedrooms >= 0, 'Bedrooms cannot be negative.');
  assertCondition(input.bathrooms >= 0, 'Bathrooms cannot be negative.');
  assertCondition(input.rentAmountCents > 0, 'Monthly rent must be greater than zero.');

  try {
    return await db.unit.create({
      data: {
        ownerUserId,
        propertyId,
        label: input.label.trim(),
        bedrooms: input.bedrooms,
        bathrooms: input.bathrooms,
        rentAmountCents: input.rentAmountCents,
      },
    });
  } catch (error) {
    if (isUniqueError(error)) {
      throw new DomainError('That unit label is already used in this property.', 'conflict');
    }
    throw error;
  }
}

export async function updateUnit(db: ScopedDb, unitId: string, input: UnitInput) {
  const unit = assertFound(await db.unit.findFirst({ where: { id: unitId } }), 'Unit not found.');
  assertCondition(unit.archivedAt === null, 'Archived units cannot be edited.', 'invalid_state');
  try {
    const result = await db.unit.updateMany({
      where: { id: unitId },
      data: {
        label: input.label.trim(),
        bedrooms: input.bedrooms,
        bathrooms: input.bathrooms,
        rentAmountCents: input.rentAmountCents,
      },
    });
    assertCondition(result.count === 1, 'Unit not found.', 'not_found');
  } catch (error) {
    if (isUniqueError(error)) {
      throw new DomainError('That unit label is already used in this property.', 'conflict');
    }
    throw error;
  }
}

export async function setUnitOffMarket(db: ScopedDb, unitId: string) {
  const active = await db.lease.count({ where: { unitId, status: 'ACTIVE' } });
  assertCondition(
    active === 0,
    'A unit with an active lease cannot be marked off-market.',
    'invalid_state',
  );
  const result = await db.unit.updateMany({
    where: { id: unitId, archivedAt: null },
    data: { status: 'OFF_MARKET' },
  });
  assertCondition(result.count === 1, 'Unit not found.', 'not_found');
}

export async function setUnitAvailable(db: ScopedDb, unitId: string) {
  const active = await db.lease.count({ where: { unitId, status: 'ACTIVE' } });
  assertCondition(
    active === 0,
    'A unit with an active lease cannot be marked available.',
    'invalid_state',
  );
  const result = await db.unit.updateMany({
    where: { id: unitId, archivedAt: null },
    data: { status: 'AVAILABLE' },
  });
  assertCondition(result.count === 1, 'Unit not found.', 'not_found');
}

export async function archiveUnit(db: ScopedDb, unitId: string) {
  const active = await db.lease.count({ where: { unitId, status: 'ACTIVE' } });
  assertCondition(
    active === 0,
    'End the active lease before archiving this unit.',
    'invalid_state',
  );
  const result = await db.unit.updateMany({
    where: { id: unitId, archivedAt: null },
    data: { archivedAt: new Date() },
  });
  assertCondition(result.count === 1, 'Unit not found or already archived.', 'not_found');
}

export async function removeUnit(db: ScopedDb, unitId: string) {
  const leaseCount = await db.lease.count({ where: { unitId } });
  assertCondition(
    leaseCount === 0,
    'A unit with lease history cannot be removed. Archive it instead.',
    'invalid_state',
  );
  const result = await db.unit.deleteMany({ where: { id: unitId } });
  assertCondition(result.count === 1, 'Unit not found.', 'not_found');
}

export async function listAvailableUnits(db: ScopedDb) {
  return db.unit.findMany({
    where: {
      archivedAt: null,
      status: 'AVAILABLE',
      leases: { none: { status: 'ACTIVE' } },
      property: {
        verification: 'VERIFIED',
        type: 'RENTAL',
        archivedAt: null,
      },
    },
    include: { property: true },
    orderBy: [{ property: { name: 'asc' } }, { label: 'asc' }],
  });
}

export function isUniqueError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002',
  );
}
