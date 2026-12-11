import { requireAdmin } from '@/lib/auth/session';
import { SiteHeader } from '@/components/site-header';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/admin"
        context={`Platform admin · ${user.name}`}
        links={[
          { href: '/admin', label: 'Accounts & owners' },
          { href: '/admin/messages', label: 'Messages' },
        ]}
        user={user}
        showSignOut
        maxWidth="max-w-7xl"
      />
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
