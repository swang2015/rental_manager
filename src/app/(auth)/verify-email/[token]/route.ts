import { NextResponse } from 'next/server';
import { createSession } from '@/lib/auth/session';
import { verifyEmailToken } from '@/lib/auth/verification';

export const dynamic = 'force-dynamic';

function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
  const protocol = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${protocol}://${host}`;
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  // Next.js may prefetch links; never consume the token before the user clicks.
  const prefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('x-middleware-prefetch') === '1' ||
    request.headers.get('rsc') === '1' ||
    request.headers.get('purpose') === 'prefetch';
  if (prefetch) return new NextResponse(null, { status: 204 });

  const { token } = await params;
  const result = await verifyEmailToken(token);

  if (!result.ok) {
    return NextResponse.redirect(
      new URL(`/verify-email?status=${result.reason}`, requestOrigin(request)),
    );
  }

  await createSession(result.userId);
  return NextResponse.redirect(new URL('/', requestOrigin(request)));
}
