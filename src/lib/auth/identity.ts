import type { SessionUser } from '@/lib/auth/session';
import { hasRole } from '@/lib/auth/session';

/** Subtitle shown under the CasaSettle mark for a signed-in account. */
export function identityLabelForUser(user: SessionUser): string {
  if (user.isSuperAdmin || hasRole(user, 'ADMIN')) return 'Platform admin';
  if (hasRole(user, 'OWNER')) return `${user.name} · Owner`;
  if (hasRole(user, 'REALTOR')) return `${user.name} · Realtor`;
  if (hasRole(user, 'VENDOR') && user.vendors.length > 0) {
    const vendor = user.vendors[0];
    return `${vendor.company ?? vendor.name} · Vendor`;
  }
  return user.name;
}

/** Subtitle shown on the tenant portal for the account being viewed. */
export function tenantIdentityLabelForUser(user: SessionUser): string {
  if (user.isSuperAdmin || hasRole(user, 'ADMIN')) return user.name;
  return identityLabelForUser(user);
}
