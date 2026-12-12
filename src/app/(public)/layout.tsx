import { getSessionUser, hasRole } from '@/lib/auth/session';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();

  const links: HeaderLink[] = [
    { href: '/listings', label: 'Browse rentals' },
    { href: '/calendar', label: 'Showing calendars' },
    ...(user ? [{ href: '/appointments', label: 'My appointments' }] : []),
    ...(user
      ? [
          {
            href: '/my-applications',
            label: 'My applications',
            disabled: !user.emailVerifiedAt,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/listings"
        links={links}
        switches={
          user && hasRole(user, 'TENANT') && user.tenancies.length > 0
            ? [{ href: '/portal', label: 'Tenant portal' }]
            : []
        }
        user={user}
        maxWidth="max-w-5xl"
      />
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
