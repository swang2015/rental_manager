import Link from 'next/link';
import { signOutAction } from '@/app/session-actions';
import { Brand } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { PortalSwitcher } from '@/components/portal-switcher';
import { SubmitButton } from '@/components/submit-button';
import { UserAvatar } from '@/components/user-avatar';
import { secondaryButtonClass } from '@/components/ui';
import type { SessionUser } from '@/lib/auth/session';
import { portalOptionsForUser } from '@/lib/auth/portals';

export type HeaderLink = {
  href: string;
  label: string;
  disabled?: boolean;
};

export function SiteHeader({
  brandHref = '/',
  context,
  links = [],
  user,
  showSignOut = false,
  showBrand = true,
  maxWidth = 'max-w-6xl',
}: {
  brandHref?: string;
  context?: string;
  links?: HeaderLink[];
  user: SessionUser | null;
  showSignOut?: boolean;
  showBrand?: boolean;
  maxWidth?: string;
}) {
  const portals = user ? portalOptionsForUser(user) : [];
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className={`mx-auto flex ${maxWidth} items-center justify-between gap-3 px-4 py-3`}>
        <div className="flex min-w-0 items-center gap-5">
          {showBrand ? (
            <Brand href={brandHref} subtitle={context} subtitleClassName="hidden sm:block" />
          ) : null}

          <nav className="hidden items-center gap-0.5 xl:flex">
            {links.map((link) => (
              <NavLink
                key={link.href}
                href={link.href}
                label={link.label}
                disabled={link.disabled}
              />
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <PortalSwitcher portals={portals} />

          {showSignOut && user ? (
            <div className="hidden sm:block">
              <form action={signOutAction}>
                <SubmitButton className="text-sm text-slate-600 underline">Sign out</SubmitButton>
              </form>
            </div>
          ) : null}

          {user ? (
            <UserAvatar name={user.name} />
          ) : (
            <Link href="/sign-in" className={`${secondaryButtonClass} px-3 py-1.5`}>
              Sign in
            </Link>
          )}

          {links.length > 0 ? (
            <details className="relative xl:hidden">
              <summary className="list-none cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 [&::-webkit-details-marker]:hidden">
                Menu
              </summary>
              <div className="absolute right-0 z-50 mt-2 max-h-[75vh] w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                {context ? <p className="px-3 py-2 text-xs text-slate-500">{context}</p> : null}
                {links.map((link) => (
                  <NavLink
                    key={link.href}
                    href={link.href}
                    label={link.label}
                    disabled={link.disabled}
                    mobile
                  />
                ))}
                {portals.length > 1 ? (
                  <div className="mt-1 border-t border-slate-100 pt-1">
                    <p className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Switch portal
                    </p>
                    {portals.map((portal) => (
                      <Link
                        key={portal.href}
                        href={portal.href}
                        className="block rounded-lg px-3 py-2 text-sm text-slate-600 no-underline hover:bg-slate-100 hover:text-slate-900"
                      >
                        {portal.label}
                      </Link>
                    ))}
                  </div>
                ) : null}
                <div className="mt-1 border-t border-slate-100 pt-1">
                  {user ? (
                    <Link
                      href="/account"
                      className="block rounded-lg px-3 py-2 text-sm text-slate-600 no-underline hover:bg-slate-100 hover:text-slate-900"
                    >
                      Your account
                    </Link>
                  ) : (
                    <Link
                      href="/sign-in"
                      className="block rounded-lg px-3 py-2 text-sm text-slate-600 no-underline hover:bg-slate-100 hover:text-slate-900"
                    >
                      Sign in
                    </Link>
                  )}
                  {showSignOut && user ? (
                    <form action={signOutAction}>
                      <SubmitButton className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100">
                        Sign out
                      </SubmitButton>
                    </form>
                  ) : null}
                </div>
              </div>
            </details>
          ) : null}
        </div>
      </div>
    </header>
  );
}
