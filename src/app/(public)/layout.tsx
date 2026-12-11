import Link from 'next/link';
import { getSessionUser, homePathForUser } from '@/lib/auth/session';
import { Brand } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { UserAvatar } from '@/components/user-avatar';
import { secondaryButtonClass } from '@/components/ui';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <Brand href="/listings" />
            <nav className="flex flex-wrap gap-1">
              <NavLink href="/listings" label="Browse rentals" />
              <NavLink href="/calendar" label="Showing calendars" />
              <NavLink href="/appointments" label="My appointments" />
              {user ? <NavLink href="/my-applications" label="My applications" /> : null}
            </nav>
          </div>
          {user ? (
            <div className="flex items-center gap-3">
              <Link
                href={homePathForUser(user)}
                className="text-sm font-medium text-slate-800 no-underline hover:text-slate-950"
              >
                {user.name}
              </Link>
              <UserAvatar name={user.name} />
            </div>
          ) : (
            <Link href="/sign-in" className={`${secondaryButtonClass} px-4 py-1.5`}>
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
