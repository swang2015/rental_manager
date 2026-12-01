import { getSessionUser } from '@/lib/auth/session';
import {
  canAccessApplication,
  getDocumentForDownload,
} from '@/lib/domain/applications';
import { getDocument } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; docId: string }> },
) {
  const user = await getSessionUser();
  const { id, docId } = await params;
  if (!user) return new Response('Unauthorized', { status: 401 });

  if (!(await canAccessApplication(user, id))) {
    return new Response('Not found', { status: 404 });
  }

  const document = await getDocumentForDownload(id, docId);
  if (!document) return new Response('Not found', { status: 404 });

  const bytes = await getDocument(document.storageKey);
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': document.contentType,
      'Content-Disposition': `attachment; filename="${document.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
