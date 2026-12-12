import { getSessionUser, homePathForUser } from '@/lib/auth/session';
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
        brandHref={user ? homePathForUser(user) : '/listings'}
        links={links}
        user={user}
        showSignOut
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-8">{children}</main>
    </div>
  );
}
