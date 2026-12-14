import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const LOCAL_DIR = path.join(process.cwd(), '.uploads');

function s3Enabled(): boolean {
  return Boolean(
    process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY,
  );
}

let client: S3Client | undefined;

function s3(): S3Client {
  client ??= new S3Client({
    region: process.env.S3_REGION ?? 'auto',
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
  });
  return client;
}

export function documentStorageMode(): 's3' | 'local' {
  if (s3Enabled()) return 's3';
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Document storage is not configured. Set the S3_* environment variables.');
  }
  return 'local';
}

export async function putDocument(key: string, body: Uint8Array, contentType: string) {
  if (documentStorageMode() === 's3') {
    await s3().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        ...(process.env.S3_SSE === 'AES256' ? { ServerSideEncryption: 'AES256' as const } : {}),
      }),
    );
    return;
  }

  const file = path.join(LOCAL_DIR, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}

export async function deleteDocument(key: string): Promise<void> {
  if (documentStorageMode() === 's3') {
    await s3().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    return;
  }

  try {
    await unlink(path.join(LOCAL_DIR, key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

export async function getDocument(key: string): Promise<Uint8Array> {
  if (documentStorageMode() === 's3') {
    const result = await s3().send(
      new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }),
    );
    if (!result.Body) throw new Error('Document not found.');
    return result.Body.transformToByteArray();
  }

  return readFile(path.join(LOCAL_DIR, key));
}
