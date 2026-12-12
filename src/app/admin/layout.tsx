import { hasRole, requireAdmin } from '@/lib/auth/session';
import { SiteHeader, type HeaderLink } from '@/components/site-header';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const switches: HeaderLink[] =
    hasRole(user, 'TENANT') && user.tenancies.length > 0
      ? [{ href: '/portal', label: 'Tenant portal' }]
      : [];

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/admin"
        context={`${user.name} · Platform admin`}
        links={[
          { href: '/admin', label: 'Accounts & owners' },
          { href: '/admin/messages', label: 'Messages' },
        ]}
        switches={switches}
        user={user}
        showSignOut
        maxWidth="max-w-7xl"
      />
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
