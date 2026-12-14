import { getActingUser, hasRole } from '@/lib/auth/session';
import { getApplicantProfileDocument } from '@/lib/domain/applicant-profiles';
import { getDocument } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ docId: string }> }) {
  const session = await getActingUser();
  const { docId } = await params;
  if (!session) return new Response('Unauthorized', { status: 401 });

  const document = await getApplicantProfileDocument(docId);
  if (!document) return new Response('Not found', { status: 404 });

  const canView =
    session.user.isSuperAdmin ||
    hasRole(session.user, 'ADMIN') ||
    document.applicantProfile.userId === session.actingUser.id;
  if (!canView) {
    return new Response('Not found', { status: 404 });
  }

  const bytes = await getDocument(document.storageKey);
  const url = new URL(request.url);
  const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': document.contentType,
      'Content-Disposition': `${disposition}; filename="${document.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
