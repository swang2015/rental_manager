import { getSessionUser, homePathForUser } from '@/lib/auth/session';
import { identityLabelForUser } from '@/lib/auth/identity';
import { standardNavForUser } from '@/lib/navigation';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const links: HeaderLink[] = user
    ? standardNavForUser(user)
    : [{ href: '/listings', label: 'Browse rentals' }];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref={user ? homePathForUser(user) : '/listings'}
        context={user ? identityLabelForUser(user) : undefined}
        links={links}
        user={user}
        showSignOut
        showBrand={Boolean(user)}
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-8">{children}</main>
    </div>
  );
}
