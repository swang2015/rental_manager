import { NextResponse } from 'next/server';
import { clearActiveTenantCookie, requireAdmin } from '@/lib/auth/session';

function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
  const protocol = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${protocol}://${host}`;
}

export async function GET(request: Request) {
  await requireAdmin();
  await clearActiveTenantCookie();
  return NextResponse.redirect(new URL('/portal', requestOrigin(request)));
}
