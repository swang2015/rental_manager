import Link from 'next/link';
import { signOutAction } from '@/app/session-actions';
import { Brand } from '@/components/brand';
import { NavLink } from '@/components/nav-link';
import { SubmitButton } from '@/components/submit-button';
import { UserAvatar } from '@/components/user-avatar';
import { secondaryButtonClass } from '@/components/ui';

export type HeaderLink = {
  href: string;
  label: string;
  disabled?: boolean;
};

export function SiteHeader({
  brandHref = '/',
  context,
  links = [],
  switches = [],
  user,
  showSignOut = false,
  maxWidth = 'max-w-6xl',
}: {
  brandHref?: string;
  context?: string;
  links?: HeaderLink[];
  switches?: HeaderLink[];
  user: { name: string } | null;
  showSignOut?: boolean;
  maxWidth?: string;
}) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className={`mx-auto flex ${maxWidth} items-center justify-between gap-3 px-4 py-3`}>
        <div className="flex min-w-0 items-center gap-5">
          <div className="flex min-w-0 flex-col">
            <Brand href={brandHref} />
            {context ? (
              <span className="mt-0.5 hidden truncate pl-10 text-xs text-slate-500 sm:block">
                {context}
              </span>
            ) : null}
          </div>

          <nav className="hidden items-center gap-1 xl:flex">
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
          {switches.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hidden rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 no-underline transition hover:bg-slate-100 hover:text-slate-900 xl:inline-flex"
            >
              {link.label}
            </Link>
          ))}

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
                {switches.length > 0 ? (
                  <div className="mt-1 border-t border-slate-100 pt-1">
                    {switches.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        className="block rounded-lg px-3 py-2 text-sm text-slate-600 no-underline hover:bg-slate-100 hover:text-slate-900"
                      >
                        {link.label}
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
