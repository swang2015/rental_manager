import { redirect } from 'next/navigation';
import { getActingUser, homePathForUser } from '@/lib/auth/session';
import { tenantIdentityLabelForUser } from '@/lib/auth/identity';
import { SiteHeader } from '@/components/site-header';

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await getActingUser();
  if (!session) redirect('/sign-in?returnTo=%2Faccount');
  const home = homePathForUser(session.actingUser);

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref={home}
        context={tenantIdentityLabelForUser(session.actingUser)}
        links={[{ href: home, label: 'Back to workspace' }]}
        user={session.user}
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-8">{children}</main>
    </div>
  );
}
