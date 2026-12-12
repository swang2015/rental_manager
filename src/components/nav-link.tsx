'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLink({
  href,
  label,
  disabled = false,
  mobile = false,
}: {
  href: string;
  label: string;
  disabled?: boolean;
  mobile?: boolean;
}) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);

  if (disabled) {
    return (
      <span
        aria-disabled="true"
        title="Verify your email address to open this page."
        className={`cursor-not-allowed text-slate-400 ${
          mobile ? 'block rounded-lg px-3 py-2 text-sm' : 'rounded-full px-2.5 py-1.5 text-sm'
        }`}
      >
        {label}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className={`no-underline transition ${
        mobile ? 'block rounded-lg px-3 py-2 text-sm' : 'rounded-full px-2.5 py-1.5 text-sm'
      } ${
        active
          ? 'bg-sky-50 font-medium text-sky-800'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      {label}
    </Link>
  );
}
