import { hasRole, requireRealtor } from '@/lib/auth/session';
import { signOutAction } from '../session-actions';
import { SubmitButton } from '@/components/submit-button';
import { BrandMark } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { UserAvatar } from '@/components/user-avatar';

export default async function RealtorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRealtor();

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-serif text-base font-semibold text-slate-900">Realtor</p>
              <p className="text-xs text-slate-500">{user.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NavLink href="/listings" label="Public listings" />
            {hasRole(user, 'OWNER') ? <NavLink href="/dashboard" label="My properties" /> : null}
            <form action={signOutAction}>
              <SubmitButton className="text-sm text-slate-600 underline">Sign out</SubmitButton>
            </form>
            <UserAvatar name={user.name} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
