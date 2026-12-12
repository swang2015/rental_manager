'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PortalOption } from '@/lib/auth/portals';

export function PortalSwitcher({ portals }: { portals: PortalOption[] }) {
  const pathname = usePathname();
  if (portals.length === 0) return null;
  const isStaffWorkspace = portals.some(
    (portal) =>
      portal.href === '/admin' || portal.href === '/dashboard' || portal.href === '/realtor',
  );
  if (portals.length === 1 && !isStaffWorkspace) return null;

  const active =
    portals.find((portal) => pathname === portal.href || pathname.startsWith(`${portal.href}/`)) ??
    portals[0];

  return (
    <details className="relative hidden sm:block">
      <summary className="flex list-none cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 [&::-webkit-details-marker]:hidden">
        Portals
        <span aria-hidden="true" className="text-slate-400">
          ▾
        </span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
        <p className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">
          Switch portal
        </p>
        {portals.map((portal) => {
          const current = portal.href === active.href;
          return (
            <Link
              key={portal.href}
              href={portal.href}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm no-underline ${
                current
                  ? 'bg-sky-50 font-medium text-sky-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {portal.label}
              {current ? <span aria-hidden="true">✓</span> : null}
            </Link>
          );
        })}
      </div>
    </details>
  );
}
