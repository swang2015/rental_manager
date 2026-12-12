import { redirect } from 'next/navigation';
import { getSessionUser, homePathForUser } from '@/lib/auth/session';
import { identityLabelForUser } from '@/lib/auth/identity';
import { SiteHeader } from '@/components/site-header';

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in?returnTo=%2Faccount');
  const home = homePathForUser(user);

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref={home}
        context={identityLabelForUser(user)}
        links={[{ href: home, label: 'Back to workspace' }]}
        user={user}
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-8">{children}</main>
    </div>
  );
}
