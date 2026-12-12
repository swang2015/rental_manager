import { NextResponse } from 'next/server';
import { verifyEmailChange } from '@/lib/auth/email-change';

export const dynamic = 'force-dynamic';

function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
  const protocol = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${protocol}://${host}`;
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const prefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('x-middleware-prefetch') === '1' ||
    request.headers.get('rsc') === '1' ||
    request.headers.get('purpose') === 'prefetch';
  if (prefetch) return new NextResponse(null, { status: 204 });

  const { token } = await params;
  const result = await verifyEmailChange(token);
  const origin = requestOrigin(request);

  if (!result.ok) {
    return NextResponse.redirect(new URL(`/verify-email-change?status=${result.reason}`, origin));
  }

  const target = new URL('/verify-email-change', origin);
  target.searchParams.set('status', 'success');
  target.searchParams.set('email', result.email);
  return NextResponse.redirect(target);
}
