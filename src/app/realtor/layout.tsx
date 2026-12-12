import { hasRole, requireRealtor } from '@/lib/auth/session';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

export default async function RealtorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRealtor();

  const links: HeaderLink[] = [
    { href: '/listings', label: 'Public listings' },
    ...(hasRole(user, 'OWNER') ? [{ href: '/dashboard', label: 'My properties' }] : []),
  ];
  const switches: HeaderLink[] =
    hasRole(user, 'TENANT') && user.tenancies.length > 0
      ? [{ href: '/portal', label: 'Tenant portal' }]
      : [];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/realtor"
        context={`${user.name} · Realtor`}
        links={links}
        switches={switches}
        user={user}
        showSignOut
        maxWidth="max-w-5xl"
      />
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
