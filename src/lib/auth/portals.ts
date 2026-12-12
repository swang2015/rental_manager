import type { SessionUser } from '@/lib/auth/session';
import { hasRole, previewTenantForUser } from '@/lib/auth/session';

export type PortalOption = {
  href: string;
  label: string;
};

function canPreviewTenant(user: SessionUser): boolean {
  return user.isSuperAdmin || hasRole(user, 'ADMIN') || hasRole(user, 'OWNER');
}

/** Portals the signed-in account can enter. */
export async function portalOptionsForUser(user: SessionUser): Promise<PortalOption[]> {
  if (!user.emailVerifiedAt) return [];

  const options: PortalOption[] = [];
  if (user.isSuperAdmin || hasRole(user, 'ADMIN')) {
    options.push({ href: '/admin', label: 'Platform admin' });
  }
  if (user.isSuperAdmin || hasRole(user, 'ADMIN') || hasRole(user, 'OWNER')) {
    options.push({ href: '/dashboard', label: 'Owner workspace' });
  }
  if (hasRole(user, 'REALTOR')) {
    options.push({ href: '/realtor', label: 'Realtor workspace' });
  }
  if (hasRole(user, 'VENDOR') && user.vendors.length > 0) {
    options.push({ href: '/vendor', label: 'Vendor portal' });
  }

  const hasTenantPortal =
    (hasRole(user, 'TENANT') && user.tenancies.length > 0) ||
    (canPreviewTenant(user) && (await previewTenantForUser(user)) !== null);
  if (hasTenantPortal) {
    options.push({ href: '/portal', label: 'Tenant portal' });
  }
  return options;
}
