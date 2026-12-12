import { hasRole, requireRealtor } from '@/lib/auth/session';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

export default async function RealtorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRealtor();

  const links: HeaderLink[] = [
    { href: '/listings', label: 'Public listings' },
    ...(hasRole(user, 'OWNER') ? [{ href: '/dashboard', label: 'My properties' }] : []),
  ];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/realtor"
        context={`${user.name} · Realtor`}
        links={links}
        user={user}
        showSignOut
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-6">{children}</main>
    </div>
  );
}
