import { hasRole, requireVendor } from '@/lib/auth/session';
import { signOutAction } from '../session-actions';
import { SubmitButton } from '@/components/submit-button';
import { BrandMark } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { UserAvatar } from '@/components/user-avatar';

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const context = await requireVendor();
  const user = context.user;

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-serif text-base font-semibold text-slate-900">
                {context.vendor.company ?? context.vendor.name} · Vendor portal
              </p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <form action={signOutAction}>
              <SubmitButton className="text-sm text-slate-600 underline">Sign out</SubmitButton>
            </form>
            <UserAvatar name={user.name} />
          </div>
        </div>
        <nav className="mx-auto flex max-w-4xl flex-wrap gap-1 px-4 pb-2">
          <NavLink href="/vendor" label="Work orders" />
          <NavLink href="/vendor/messages" label="Messages" />
          {hasRole(user, 'OWNER') ? <NavLink href="/dashboard" label="My properties" /> : null}
          {hasRole(user, 'TENANT') && user.tenancies.length > 0 ? (
            <NavLink href="/portal" label="Tenant portal" />
          ) : null}
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
