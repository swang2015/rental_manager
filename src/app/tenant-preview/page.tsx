import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser, hasRole, homePathForUser } from '@/lib/auth/session';
import { SiteHeader } from '@/components/site-header';
import { Card, PageHeader, secondaryButtonClass } from '@/components/ui';

export default async function TenantPreviewPage() {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in?returnTo=%2Ftenant-preview');
  if (!(user.isSuperAdmin || hasRole(user, 'ADMIN') || hasRole(user, 'OWNER'))) {
    redirect(homePathForUser(user));
  }

  const home = homePathForUser(user);

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref={home}
        context="Tenant preview"
        links={[{ href: home, label: 'Back to workspace' }]}
        user={user}
        showSignOut
        maxWidth="max-w-3xl"
      />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <PageHeader
          title="Tenant portal"
          subtitle="Preview mode · This account does not have an active tenancy yet."
        />
        <Card title="No active tenant to preview">
          <p className="text-sm text-slate-600">
            The tenant portal shows lease, rent, and maintenance information for an active tenant.
            Invite a tenant and activate a lease in your owner workspace, then switch back here to
            see the full portal.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={home} className={secondaryButtonClass}>
              Back to workspace
            </Link>
            <Link href="/tenants" className={secondaryButtonClass}>
              Manage tenants
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
