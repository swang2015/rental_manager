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

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/vendor"
        context={`${context.vendor.company ?? context.vendor.name} · Vendor`}
        links={links}
        user={user}
        showSignOut
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-6">{children}</main>
    </div>
  );
}
