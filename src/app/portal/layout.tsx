import { requireTenant } from '@/lib/auth/session';
import { identityLabelForUser } from '@/lib/auth/identity';
import { SiteHeader } from '@/components/site-header';

const TENANT_NAV = [
  { href: '/portal', label: 'Home' },
  { href: '/portal/lease', label: 'Lease' },
  { href: '/portal/rent', label: 'Rent' },
  { href: '/portal/maintenance', label: 'Maintenance' },
  { href: '/portal/messages', label: 'Messages' },
  { href: '/portal/contact', label: 'Contact' },
];

const SEARCH_NAV = [
  { href: '/portal', label: 'Home' },
  { href: '/listings', label: 'Browse rentals' },
  { href: '/my-applications', label: 'My applications' },
  { href: '/appointments', label: 'My appointments' },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const context = await requireTenant();
  const portalUserName = context.tenant?.name ?? context.portalUser.name;
  const contextLabel = context.isImpersonating
    ? `${portalUserName} · ${context.tenant ? 'Tenant' : 'Standard user'}`
    : identityLabelForUser(context.user);

  return (
    <div className="min-h-screen">
      <SiteHeader
        brandHref="/portal"
        context={contextLabel}
        links={context.tenant ? TENANT_NAV : SEARCH_NAV}
        user={context.user}
        showSignOut
        maxWidth="max-w-[1400px]"
      />
      <main className="mx-auto max-w-[1400px] px-4 py-6">{children}</main>
    </div>
  );
}
