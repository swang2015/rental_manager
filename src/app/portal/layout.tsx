import { requireTenant } from '@/lib/auth/session';
import { SiteHeader } from '@/components/site-header';

const NAV = [
  { href: '/portal', label: 'Home' },
  { href: '/portal/lease', label: 'Lease' },
  { href: '/portal/rent', label: 'Rent' },
  { href: '/portal/maintenance', label: 'Maintenance' },
  { href: '/portal/messages', label: 'Messages' },
  { href: '/portal/contact', label: 'Contact' },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const context = await requireTenant();

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/portal"
        context={`${context.owner.name} · ${context.tenant.name}`}
        links={NAV}
        user={context.user}
        showSignOut
        maxWidth="max-w-4xl"
      />
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
