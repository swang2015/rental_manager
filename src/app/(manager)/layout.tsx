import { hasRole, requireManager } from '@/lib/auth/session';
import { signOutAction } from '../session-actions';
import { SubmitButton } from '@/components/submit-button';
import { BrandMark } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { UserAvatar } from '@/components/user-avatar';

const NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/properties', label: 'Properties' },
  { href: '/tenants', label: 'Tenants' },
  { href: '/leases', label: 'Leases' },
  { href: '/rent', label: 'Rent' },
  { href: '/maintenance', label: 'Maintenance' },
  { href: '/showings', label: 'Showings' },
  { href: '/applications', label: 'Applications' },
  { href: '/messages', label: 'Messages' },
  { href: '/vendors', label: 'Vendors' },
];

export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const context = await requireManager();
  const user = context.user;
  const verifiedProperties = await context.db.property.count({
    where: { verification: 'VERIFIED', archivedAt: null },
  });
  const locked = !context.isSuperAdmin && !hasRole(user, 'ADMIN') && verifiedProperties === 0;
  const nav = locked ? NAV.filter((item) => item.href === '/properties') : NAV;

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-serif text-base font-semibold text-slate-900">CasaSettle</p>
              <p className="text-xs text-slate-500">
                {context.owner.name} ·{' '}
                {context.isSuperAdmin ? 'Superadmin' : hasRole(user, 'ADMIN') ? 'Admin' : 'Owner'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <form action={signOutAction}>
              <SubmitButton className="text-sm text-slate-600 underline">Sign out</SubmitButton>
            </form>
            <UserAvatar name={user.name} />
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl flex-wrap gap-1 px-4 pb-2">
          {nav.map((item) => (
            <NavLink key={item.href} href={item.href} label={item.label} />
          ))}
          {hasRole(user, 'TENANT') && user.tenancies.length > 0 ? (
            <NavLink href="/portal" label="Tenant portal" />
          ) : null}
          {hasRole(user, 'VENDOR') && user.vendors.length > 0 ? (
            <NavLink href="/vendor" label="Vendor portal" />
          ) : null}
          {context.isSuperAdmin || hasRole(user, 'ADMIN') ? (
            <NavLink href="/admin" label="Platform admin" />
          ) : null}
        </nav>
      </header>
      {locked ? (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto max-w-6xl px-4 py-2 text-sm text-amber-900">
            Your owner workspace is locked until an administrator verifies your first property. Add
            a property under <strong>Properties</strong> and wait for approval.
          </div>
        </div>
      ) : null}
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
