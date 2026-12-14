import { getActingUser, homePathForUser } from '@/lib/auth/session';
import { tenantIdentityLabelForUser } from '@/lib/auth/identity';
import { standardNavForUser } from '@/lib/navigation';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const session = await getActingUser();
  const user = session?.user ?? null;
  const actingUser = session?.actingUser ?? null;
  const links: HeaderLink[] = actingUser ? standardNavForUser(actingUser) : [];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref={actingUser ? homePathForUser(actingUser) : '/listings'}
        context={actingUser ? tenantIdentityLabelForUser(actingUser) : undefined}
        links={links}
        user={user}
        showSignOut
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-8">{children}</main>
    </div>
  );
}
