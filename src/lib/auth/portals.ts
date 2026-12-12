import type { SessionUser } from '@/lib/auth/session';
import { hasRole } from '@/lib/auth/session';

export type PortalOption = {
  href: string;
  label: string;
};

/** Portals the signed-in account can enter. */
export function portalOptionsForUser(user: SessionUser): PortalOption[] {
  if (!user.emailVerifiedAt) return [];

  const options: PortalOption[] = [];
  if (user.isSuperAdmin || hasRole(user, 'ADMIN')) {
    options.push({ href: '/admin', label: 'Admin portal' });
  }
  if (hasRole(user, 'OWNER')) {
    options.push({ href: '/dashboard', label: 'Owner workspace' });
  }
  if (hasRole(user, 'REALTOR')) {
    options.push({ href: '/realtor', label: 'Realtor workspace' });
  }
  if (hasRole(user, 'VENDOR') && user.vendors.length > 0) {
    options.push({ href: '/vendor', label: 'Vendor portal' });
  }
  // Tenant access is standard for every verified account.
  options.push({ href: '/portal', label: 'Tenant portal' });
  return options;
}
