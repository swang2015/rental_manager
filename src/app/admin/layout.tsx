import { requireAdmin } from '@/lib/auth/session';
import { signOutAction } from '../session-actions';
import { SubmitButton } from '@/components/submit-button';
import { BrandMark } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { UserAvatar } from '@/components/user-avatar';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-serif text-base font-semibold text-slate-900">Platform admin</p>
              <p className="text-xs text-slate-500">
                {user.name} · {user.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NavLink href="/admin" label="Accounts & owners" />
            <NavLink href="/admin/messages" label="Messages" />
            <form action={signOutAction}>
              <SubmitButton className="text-sm text-slate-600 underline">Sign out</SubmitButton>
            </form>
            <UserAvatar name={user.name} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
