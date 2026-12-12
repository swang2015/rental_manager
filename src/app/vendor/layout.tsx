import { hasRole, requireVendor } from '@/lib/auth/session';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const context = await requireVendor();
  const user = context.user;

  const links: HeaderLink[] = [
    { href: '/vendor', label: 'Work orders' },
    { href: '/vendor/messages', label: 'Messages' },
    ...(hasRole(user, 'OWNER') ? [{ href: '/dashboard', label: 'My properties' }] : []),
  ];
  const switches: HeaderLink[] =
    hasRole(user, 'TENANT') && user.tenancies.length > 0
      ? [{ href: '/portal', label: 'Tenant portal' }]
      : [];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/vendor"
        context={context.vendor.company ?? context.vendor.name}
        links={links}
        switches={switches}
        user={user}
        showSignOut
        maxWidth="max-w-4xl"
      />
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
