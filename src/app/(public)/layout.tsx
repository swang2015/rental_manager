import Link from 'next/link';
import { getSessionUser, homePathForUser } from '@/lib/auth/session';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-4">
            <Link href="/listings" className="text-sm font-semibold no-underline">
              Rental Management
            </Link>
            <Link href="/listings" className="text-sm text-slate-700 no-underline hover:underline">
              Browse rentals
            </Link>
            <Link
              href="/calendar"
              className="text-sm text-slate-700 no-underline hover:underline"
            >
              Showing calendar
            </Link>
            <Link
              href="/appointments"
              className="text-sm text-slate-700 no-underline hover:underline"
            >
              My appointments
            </Link>
            {user ? (
              <Link
                href="/my-applications"
                className="text-sm text-slate-700 no-underline hover:underline"
              >
                My applications
              </Link>
            ) : null}
          </div>
          {user ? (
            <Link
              href={homePathForUser(user)}
              className="text-sm font-medium text-slate-900 no-underline"
            >
              {user.name}
            </Link>
          ) : (
            <Link href="/sign-in" className="text-sm font-medium text-slate-900 no-underline">
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
