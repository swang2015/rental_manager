import Link from 'next/link';
import { hasRole, requireRealtor } from '@/lib/auth/session';
import { signOutAction } from '../session-actions';
import { SubmitButton } from '@/components/submit-button';

export default async function RealtorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRealtor();

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">RentEase · Realtor</p>
            <p className="text-xs text-slate-500">{user.name}</p>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/listings" className="text-sm text-slate-700 no-underline">
              Public listings
            </Link>
            {hasRole(user, 'OWNER') ? (
              <Link href="/dashboard" className="text-sm text-slate-700 no-underline">
                My properties
              </Link>
            ) : null}
            <form action={signOutAction}>
              <SubmitButton className="text-sm text-slate-600 underline">Sign out</SubmitButton>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
