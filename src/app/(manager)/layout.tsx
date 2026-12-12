import { hasRole, requireManager } from '@/lib/auth/session';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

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
  const role = context.isSuperAdmin ? 'Superadmin' : hasRole(user, 'ADMIN') ? 'Admin' : 'Owner';

  const links: HeaderLink[] = [
    ...nav,
    ...(hasRole(user, 'VENDOR') && user.vendors.length > 0
      ? [{ href: '/vendor', label: 'Vendor portal' }]
      : []),
    ...(context.isSuperAdmin || hasRole(user, 'ADMIN')
      ? [{ href: '/admin', label: 'Platform admin' }]
      : []),
  ];
  const switches: HeaderLink[] =
    hasRole(user, 'TENANT') && user.tenancies.length > 0
      ? [{ href: '/portal', label: 'Tenant portal' }]
      : [];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/dashboard"
        context={`${context.owner.name} · ${role}`}
        links={links}
        switches={switches}
        user={user}
        showSignOut
        maxWidth="max-w-7xl"
      />
      {locked ? (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto max-w-6xl px-4 py-2 text-sm text-amber-900">
            Your owner workspace is locked until an administrator verifies your first property. Add
            a property under <strong>Properties</strong> and wait for approval.
          </div>
        </div>
      ) : null}
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
