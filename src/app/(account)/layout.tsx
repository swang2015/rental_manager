import { redirect } from 'next/navigation';
import { getSessionUser, hasRole, homePathForUser } from '@/lib/auth/session';
import { SiteHeader } from '@/components/site-header';

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in?returnTo=%2Faccount');
  const home = homePathForUser(user);

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref={home}
        context="Your account"
        links={[{ href: home, label: 'Back to workspace' }]}
        switches={
          hasRole(user, 'TENANT') && user.tenancies.length > 0
            ? [{ href: '/portal', label: 'Tenant portal' }]
            : []
        }
        user={user}
        maxWidth="max-w-3xl"
      />
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
    </div>
  );
}
