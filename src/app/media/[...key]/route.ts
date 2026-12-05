import { getDocument } from '@/lib/storage';

export const dynamic = 'force-dynamic';

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key } = await params;
  const path = key.join('/');
  if (path.includes('..') || path.startsWith('/') || !path.startsWith('properties/')) {
    return new Response('Not found', { status: 404 });
  }

  try {
    const bytes = await getDocument(path);
    const extension = path.split('.').pop()?.toLowerCase() ?? '';
    return new Response(Buffer.from(bytes), {
      headers: {
        'Content-Type': TYPES[extension] ?? 'application/octet-stream',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
