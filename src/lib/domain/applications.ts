import { randomUUID } from 'node:crypto';
import type { DocumentKind } from '@prisma/client';
import type { SessionUser } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { deleteDocument, getDocument, putDocument } from '@/lib/storage';
import { buildApplicationDecisionEmail, sendEmail } from '@/lib/email';
import { assertCondition, assertFound } from '@/lib/domain/errors';

const REQUIRED_DOCS: DocumentKind[] = ['PAYSTUB', 'ID', 'CREDIT_REPORT'];

export function documentKindLabel(kind: DocumentKind): string {
  if (kind === 'PAYSTUB') return 'Pay stub';
  if (kind === 'ID') return 'Government ID';
  return 'Credit report';
}

export type ApplicationDocumentInput = {
  filename: string;
  contentType: string;
  sizeBytes: number;
  storageKey: string;
};

export async function submitApplication(input: {
  userId: string;
  propertyId: string;
  unitId: string;
  applicantProfileId?: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  currentAddress: string;
  employer: string;
  monthlyIncomeCents: number;
  moveInDate: Date;
  occupants: number;
  hasPets: boolean;
  coResidents?: string | null;
  message?: string | null;
  documents: Record<DocumentKind, ApplicationDocumentInput>;
}) {
  const property = assertFound(
    await prisma.property.findFirst({
      where: {
        id: input.propertyId,
        archivedAt: null,
        type: 'RENTAL',
        verification: 'VERIFIED',
        showingsEnabled: true,
      },
      include: { units: true },
    }),
    'This listing is not available.',
  );
  const unit = assertFound(
    property.units.find(
      (candidate) => candidate.id === input.unitId && candidate.archivedAt === null,
    ),
    'Choose an available unit.',
  );

  assertCondition(input.firstName.trim().length > 0, 'First name is required.');
  assertCondition(input.lastName.trim().length > 0, 'Last name is required.');
  assertCondition(input.phone.trim().length > 0, 'Phone is required.');
  assertCondition(input.currentAddress.trim().length > 0, 'Current address is required.');
  assertCondition(input.employer.trim().length > 0, 'Employer is required.');
  assertCondition(input.monthlyIncomeCents > 0, 'Monthly income is required.');
  assertCondition(input.occupants >= 1, 'At least one occupant is required.');
  for (const kind of REQUIRED_DOCS) {
    assertCondition(Boolean(input.documents[kind]), `${documentKindLabel(kind)} is required.`);
  }

  const copiedDocuments: (ApplicationDocumentInput & { kind: DocumentKind })[] = [];
  try {
    for (const kind of REQUIRED_DOCS) {
      const source = input.documents[kind];
      const bytes = await getDocument(source.storageKey);
      const storageKey = `applications/${property.id}/${randomUUID()}-${kind}-${source.filename.replace(
        /[^a-zA-Z0-9._-]/g,
        '_',
      )}`;
      await putDocument(storageKey, bytes, source.contentType);
      copiedDocuments.push({
        kind,
        filename: source.filename,
        contentType: source.contentType,
        sizeBytes: source.sizeBytes,
        storageKey,
      });
    }

    return await prisma.$transaction(async (tx) => {
      const application = await tx.application.create({
        data: {
          ownerUserId: property.ownerUserId,
          propertyId: property.id,
          unitId: unit.id,
          applicantUserId: input.userId,
          applicantProfileId: input.applicantProfileId ?? null,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone.trim(),
          currentAddress: input.currentAddress.trim(),
          employer: input.employer.trim(),
          monthlyIncomeCents: input.monthlyIncomeCents,
          moveInDate: input.moveInDate,
          occupants: input.occupants,
          hasPets: input.hasPets,
          coResidents: input.coResidents?.trim() || null,
          message: input.message?.trim() || null,
        },
      });

      for (const document of copiedDocuments) {
        await tx.applicationDocument.create({
          data: {
            ownerUserId: property.ownerUserId,
            applicationId: application.id,
            kind: document.kind,
            filename: document.filename,
            contentType: document.contentType,
            sizeBytes: document.sizeBytes,
            storageKey: document.storageKey,
          },
        });
      }

      return application;
    });
  } catch (error) {
    await Promise.allSettled(
      copiedDocuments.map((document) => deleteDocument(document.storageKey)),
    );
    throw error;
  }
}

export async function listApplicationsForOwner(ownerUserId: string, status?: string) {
  return prisma.application.findMany({
    where: {
      ownerUserId,
      ...(status ? { status: status as 'SUBMITTED' | 'APPROVED' | 'DECLINED' | 'WITHDRAWN' } : {}),
    },
    include: {
      property: { select: { name: true, addressLine1: true, city: true } },
      applicant: { select: { name: true, email: true } },
      _count: { select: { documents: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getApplication(id: string) {
  return prisma.application.findUnique({
    where: { id },
    include: {
      property: { select: { id: true, name: true, addressLine1: true, city: true, region: true } },
      applicant: { select: { name: true, email: true } },
      documents: { orderBy: { createdAt: 'asc' } },
    },
  });
}

export async function listApplicationsForApplicant(userId: string) {
  return prisma.application.findMany({
    where: { applicantUserId: userId },
    include: {
      property: { select: { id: true, name: true, addressLine1: true, city: true } },
      documents: { select: { id: true, kind: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function decideApplication(input: {
  ownerUserId: string;
  applicationId: string;
  approved: boolean;
  note?: string | null;
  actorUserId: string;
}) {
  const application = assertFound(
    await prisma.application.findFirst({
      where: { id: input.applicationId, ownerUserId: input.ownerUserId },
      include: { property: true },
    }),
    'Application not found.',
  );
  assertCondition(
    application.status === 'SUBMITTED',
    'This application was already decided.',
    'invalid_state',
  );

  if (input.approved) {
    assertCondition(
      application.property.verification === 'VERIFIED',
      'Verify this property before approving an application.',
      'invalid_state',
    );
    const unit = assertFound(
      application.unitId
        ? await prisma.unit.findFirst({
            where: { id: application.unitId, ownerUserId: input.ownerUserId, archivedAt: null },
          })
        : null,
      'This application has no unit to lease.',
    );
    const activeLease = await prisma.lease.count({ where: { unitId: unit.id, status: 'ACTIVE' } });
    assertCondition(activeLease === 0, 'That unit already has an active lease.', 'conflict');

    const start = application.moveInDate;
    const end = new Date(
      Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), start.getUTCDate()),
    );

    await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.upsert({
        where: {
          ownerUserId_userId: {
            ownerUserId: input.ownerUserId,
            userId: application.applicantUserId,
          },
        },
        create: {
          ownerUserId: input.ownerUserId,
          userId: application.applicantUserId,
          name: `${application.firstName} ${application.lastName}`.trim(),
          email: application.email,
          phone: application.phone,
        },
        update: { status: 'ACTIVE' },
      });

      await tx.lease.create({
        data: {
          ownerUserId: input.ownerUserId,
          unitId: unit.id,
          tenantId: tenant.id,
          startDate: start,
          endDate: end,
          rentAmountCents: unit.rentAmountCents,
          depositAmountCents: unit.rentAmountCents,
          dueDay: 5,
          status: 'DRAFT',
        },
      });

      await tx.application.update({
        where: { id: application.id },
        data: {
          status: 'APPROVED',
          decisionNote: input.note?.trim() || null,
          decidedAt: new Date(),
        },
      });
    });
  } else {
    await prisma.application.update({
      where: { id: application.id },
      data: {
        status: 'DECLINED',
        decisionNote: input.note?.trim() || null,
        decidedAt: new Date(),
      },
    });
  }

  await sendEmail({
    to: application.email,
    ...buildApplicationDecisionEmail({
      name: `${application.firstName} ${application.lastName}`.trim(),
      propertyName: application.property.name,
      approved: input.approved,
      note: input.note,
    }),
  });
}

export function applicationDownloadUrl(applicationId: string, documentId: string): string {
  return `/applications/${applicationId}/documents/${documentId}`;
}

export async function canAccessApplication(user: SessionUser, applicationId: string) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { ownerUserId: true, applicantUserId: true },
  });
  if (!application) return false;
  return (
    user.isSuperAdmin ||
    user.roles.some((role) => role.role === 'ADMIN') ||
    application.ownerUserId === user.id ||
    application.applicantUserId === user.id
  );
}

export async function getDocumentForDownload(applicationId: string, documentId: string) {
  return prisma.applicationDocument.findFirst({
    where: { id: documentId, applicationId },
  });
}

export async function getPublicApplicationContext(propertyId: string) {
  const property = await prisma.property.findFirst({
    where: {
      id: propertyId,
      archivedAt: null,
      verification: 'VERIFIED',
      showingsEnabled: true,
    },
    include: {
      units: { where: { archivedAt: null }, orderBy: { label: 'asc' } },
    },
  });
  if (!property) return null;
  return property;
}
