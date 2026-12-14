import { randomUUID } from 'node:crypto';
import type { DocumentKind } from '@prisma/client';
import { prisma } from '@/lib/db';
import { assertCondition, assertFound } from '@/lib/domain/errors';
import { documentKindLabel } from '@/lib/domain/applications';
import { deleteDocument, putDocument } from '@/lib/storage';
import { formMoneyCents, formNumber, formOptionalValue, formValue } from '@/lib/actions/helpers';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const APPLICANT_PROFILE_DOCUMENT_KINDS: DocumentKind[] = ['PAYSTUB', 'ID', 'CREDIT_REPORT'];

export type ApplicantProfileInput = {
  firstName: string;
  lastName: string;
  phone: string;
  currentAddress: string;
  employer: string;
  monthlyIncomeCents: number;
  occupants: number;
  hasPets: boolean;
  coResidents?: string | null;
};

export type ApplicantProfileDocumentFiles = Partial<Record<DocumentKind, File | null>>;

type StoredProfileDocument = {
  kind: DocumentKind;
  filename: string;
  contentType: string;
  sizeBytes: number;
  storageKey: string;
};

export function applicantProfileInputFromForm(form: FormData): ApplicantProfileInput {
  return {
    firstName: formValue(form, 'firstName'),
    lastName: formValue(form, 'lastName'),
    phone: formValue(form, 'phone'),
    currentAddress: formValue(form, 'currentAddress'),
    employer: formValue(form, 'employer'),
    monthlyIncomeCents: formMoneyCents(form, 'monthlyIncome'),
    occupants: formNumber(form, 'occupants'),
    hasPets: formValue(form, 'hasPets') === 'true',
    coResidents: formOptionalValue(form, 'coResidents'),
  };
}

export function applicantProfileFilesFromForm(form: FormData): ApplicantProfileDocumentFiles {
  const fileFrom = (key: string): File | null => {
    const value = form.get(key);
    return value instanceof File && value.size > 0 ? value : null;
  };
  return {
    PAYSTUB: fileFrom('paystub'),
    ID: fileFrom('idDocument'),
    CREDIT_REPORT: fileFrom('creditReport'),
  };
}

function normalizeApplicantProfile(input: ApplicantProfileInput) {
  assertCondition(input.firstName.trim().length > 0, 'First name is required.');
  assertCondition(input.lastName.trim().length > 0, 'Last name is required.');
  assertCondition(input.phone.trim().length > 0, 'Phone is required.');
  assertCondition(input.currentAddress.trim().length > 0, 'Current address is required.');
  assertCondition(input.employer.trim().length > 0, 'Employer is required.');
  assertCondition(input.monthlyIncomeCents > 0, 'Monthly income is required.');
  assertCondition(input.occupants >= 1, 'At least one occupant is required.');

  return {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    phone: input.phone.trim(),
    currentAddress: input.currentAddress.trim(),
    employer: input.employer.trim(),
    monthlyIncomeCents: input.monthlyIncomeCents,
    occupants: input.occupants,
    hasPets: input.hasPets,
    coResidents: input.coResidents?.trim() || null,
  };
}

function assertProfileFile(
  file: File | null | undefined,
  kind: DocumentKind,
): asserts file is File {
  const label = documentKindLabel(kind);
  assertCondition(Boolean(file && file.size > 0), `${label} is required.`);
  assertCondition(file!.size <= MAX_FILE_BYTES, `${label} must be under 5 MB.`);
  assertCondition(ALLOWED_TYPES.includes(file!.type), `${label} must be a PDF, JPEG, or PNG.`);
}

async function storeProfileFile(userId: string, kind: DocumentKind, file: File) {
  const label = documentKindLabel(kind);
  assertProfileFile(file, kind);
  const key = `applicant-profiles/${userId}/${kind}-${randomUUID()}-${file.name.replace(
    /[^a-zA-Z0-9._-]/g,
    '_',
  )}`;
  let body: Uint8Array;
  try {
    body = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Could not read the file.';
    throw new Error(`Could not read ${label}: ${reason}`);
  }
  try {
    await putDocument(key, body, file.type);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Storage is unavailable.';
    throw new Error(`Could not upload ${label}: ${reason}`);
  }
  return {
    kind,
    filename: file.name,
    contentType: file.type,
    sizeBytes: file.size,
    storageKey: key,
  };
}

async function deleteUnusedProfileStorageKeys(keys: string[]) {
  for (const key of new Set(keys)) {
    const referenced = await prisma.applicationDocument.count({ where: { storageKey: key } });
    if (referenced === 0) {
      await deleteDocument(key).catch(() => {});
    }
  }
}

export async function listApplicantProfiles(userId: string) {
  return prisma.applicantProfile.findMany({
    where: { userId },
    include: { documents: { orderBy: { createdAt: 'asc' } } },
    orderBy: { createdAt: 'asc' },
  });
}

export async function getApplicantProfile(userId: string, profileId: string) {
  return prisma.applicantProfile.findFirst({
    where: { id: profileId, userId },
    include: { documents: { orderBy: { createdAt: 'asc' } } },
  });
}

export async function createApplicantProfile(
  userId: string,
  input: ApplicantProfileInput,
  files: ApplicantProfileDocumentFiles,
) {
  const data = normalizeApplicantProfile(input);
  const documents: StoredProfileDocument[] = [];
  try {
    for (const kind of APPLICANT_PROFILE_DOCUMENT_KINDS) {
      const file = files[kind];
      assertProfileFile(file, kind);
      documents.push(await storeProfileFile(userId, kind, file));
    }

    return await prisma.$transaction(async (tx) => {
      const profile = await tx.applicantProfile.create({
        data: { userId, ...data },
      });
      for (const document of documents) {
        await tx.applicantProfileDocument.create({
          data: { applicantProfileId: profile.id, ...document },
        });
      }
      return profile;
    });
  } catch (error) {
    await Promise.allSettled(documents.map((document) => deleteDocument(document.storageKey)));
    throw error;
  }
}

export async function updateApplicantProfile(
  userId: string,
  profileId: string,
  input: ApplicantProfileInput,
  files: ApplicantProfileDocumentFiles = {},
) {
  const existing = assertFound(
    await getApplicantProfile(userId, profileId),
    'Applicant profile not found.',
  );
  const data = normalizeApplicantProfile(input);
  const documents: StoredProfileDocument[] = [];
  try {
    for (const kind of APPLICANT_PROFILE_DOCUMENT_KINDS) {
      const file = files[kind];
      if (!file || file.size === 0) continue;
      assertProfileFile(file, kind);
      documents.push(await storeProfileFile(userId, kind, file));
    }

    await prisma.$transaction(async (tx) => {
      const result = await tx.applicantProfile.updateMany({
        where: { id: existing.id, userId },
        data,
      });
      assertCondition(result.count === 1, 'Applicant profile not found.', 'not_found');
      for (const document of documents) {
        await tx.applicantProfileDocument.upsert({
          where: {
            applicantProfileId_kind: {
              applicantProfileId: existing.id,
              kind: document.kind,
            },
          },
          create: { applicantProfileId: existing.id, ...document },
          update: {
            filename: document.filename,
            contentType: document.contentType,
            sizeBytes: document.sizeBytes,
            storageKey: document.storageKey,
          },
        });
      }
    });
  } catch (error) {
    await Promise.allSettled(documents.map((document) => deleteDocument(document.storageKey)));
    throw error;
  }

  const replacedKeys = documents
    .map((document) => existing.documents.find((item) => item.kind === document.kind)?.storageKey)
    .filter((key): key is string => Boolean(key));
  await deleteUnusedProfileStorageKeys(replacedKeys);
}

export async function deleteApplicantProfile(userId: string, profileId: string) {
  const existing = assertFound(
    await getApplicantProfile(userId, profileId),
    'Applicant profile not found.',
  );
  const result = await prisma.applicantProfile.deleteMany({
    where: { id: profileId, userId },
  });
  assertCondition(result.count === 1, 'Applicant profile not found.', 'not_found');
  await deleteUnusedProfileStorageKeys(existing.documents.map((document) => document.storageKey));
}

export async function getApplicantProfileDocument(documentId: string) {
  return prisma.applicantProfileDocument.findUnique({
    where: { id: documentId },
    include: { applicantProfile: { select: { id: true, userId: true } } },
  });
}

export function applicantProfileDocumentUrl(documentId: string): string {
  return `/portal/applicant-profiles/documents/${documentId}`;
}
