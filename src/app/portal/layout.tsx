import { requireTenant } from '@/lib/auth/session';
import { signOutAction } from '../session-actions';
import { SubmitButton } from '@/components/submit-button';
import { BrandMark } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { UserAvatar } from '@/components/user-avatar';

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
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-serif text-base font-semibold text-slate-900">
                {context.owner.name} · Tenant portal
              </p>
              <p className="text-xs text-slate-500">{context.tenant.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <form action={signOutAction}>
              <SubmitButton className="text-sm text-slate-600 underline">Sign out</SubmitButton>
            </form>
            <UserAvatar name={context.user.name} />
          </div>
        </div>
        <nav className="mx-auto flex max-w-4xl flex-wrap gap-1 px-4 pb-2">
          {NAV.map((item) => (
            <NavLink key={item.href} href={item.href} label={item.label} />
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
