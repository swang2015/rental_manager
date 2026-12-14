import { requireTenant } from '@/lib/auth/session';
import { tenantIdentityLabelForUser } from '@/lib/auth/identity';
import { SiteHeader } from '@/components/site-header';

const TENANT_NAV = [
  { href: '/portal', label: 'Home' },
  { href: '/portal/lease', label: 'Lease' },
  { href: '/portal/rent', label: 'Rent' },
  { href: '/portal/maintenance', label: 'Maintenance' },
  { href: '/portal/messages', label: 'Messages' },
  { href: '/portal/contact', label: 'Contact' },
  { href: '/portal/applicant-profiles', label: 'Applicant profiles' },
];

const SEARCH_NAV = [
  { href: '/portal', label: 'Home' },
  { href: '/listings', label: 'Browse rentals' },
  { href: '/appointments', label: 'My appointments' },
  { href: '/my-applications', label: 'My applications' },
  { href: '/portal/applicant-profiles', label: 'Applicant profiles' },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const context = await requireTenant();
  const contextLabel = tenantIdentityLabelForUser(context.identityUser);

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
