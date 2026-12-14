import { createHash, randomBytes } from 'node:crypto';
import type { UserRoleType } from '@prisma/client';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { scopedDb } from '@/lib/db/scoped';

const SESSION_COOKIE = 'rm_session';
/** Owner whose portfolio a superadmin is currently working inside. */
export const ACTIVE_OWNER_COOKIE = 'rm_owner';
/** User whose tenant portal an admin is currently viewing. */
export const ACTIVE_TENANT_COOKIE = 'rm_tenant';
const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const ACTIVE_OWNER_MAX_AGE_SECONDS = 12 * 60 * 60;

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS);
  await prisma.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt },
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SESSION_COOKIE_SECURE === 'true',
    path: '/',
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  store.delete(SESSION_COOKIE);
  store.delete(ACTIVE_OWNER_COOKIE);
  store.delete(ACTIVE_TENANT_COOKIE);
}

export async function getSessionUser() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          roles: true,
          tenancies: {
            where: { status: 'ACTIVE' },
            include: { owner: true },
            orderBy: { createdAt: 'asc' },
          },
          vendors: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
    },
  });

  if (!session) return null;

  // Enforce an absolute 12-hour lifetime even for sessions created before this
  // limit existed (their stored expiresAt may still be 30 days out).
  if (
    session.createdAt.getTime() + SESSION_MAX_AGE_MS <= Date.now() ||
    session.expiresAt.getTime() <= Date.now()
  ) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  if (session.user.status === 'DISABLED') return null;
  return session.user;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

export function hasRole(user: SessionUser, role: UserRoleType): boolean {
  return user.roles.some((entry) => entry.role === role);
}

export function homePathForUser(user: SessionUser): string {
  if (!user.emailVerifiedAt) return '/appointments';
  if (user.isSuperAdmin || hasRole(user, 'ADMIN')) return '/admin';
  if (hasRole(user, 'OWNER')) return '/dashboard';
  if (hasRole(user, 'REALTOR')) return '/realtor';
  if (hasRole(user, 'VENDOR')) return '/vendor';
  return '/portal';
}

async function selectedOwnerForSuperAdmin() {
  const store = await cookies();
  const selectedId = store.get(ACTIVE_OWNER_COOKIE)?.value;
  if (selectedId) {
    const selected = await prisma.user.findFirst({
      where: { id: selectedId, roles: { some: { role: 'OWNER' } } },
    });
    if (selected) return selected;
  }
  return prisma.user.findFirst({
    where: { roles: { some: { role: 'OWNER' } }, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });
}

function ownerContext(
  user: SessionUser,
  owner: NonNullable<Awaited<ReturnType<typeof selectedOwnerForSuperAdmin>>>,
) {
  return {
    user,
    owner,
    ownerUserId: owner.id,
    timezone: owner.timezone,
    db: scopedDb(owner.id),
    isSuperAdmin: user.isSuperAdmin,
  };
}

export async function setActiveOwnerCookie(ownerUserId: string): Promise<void> {
  const store = await cookies();
  store.set(ACTIVE_OWNER_COOKIE, ownerUserId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SESSION_COOKIE_SECURE === 'true',
    path: '/',
    maxAge: ACTIVE_OWNER_MAX_AGE_SECONDS,
  });
}

export async function setActiveTenantCookie(userId: string): Promise<void> {
  const store = await cookies();
  store.set(ACTIVE_TENANT_COOKIE, userId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SESSION_COOKIE_SECURE === 'true',
    path: '/',
    maxAge: ACTIVE_OWNER_MAX_AGE_SECONDS,
  });
}

export async function clearActiveTenantCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ACTIVE_TENANT_COOKIE);
}

/** Owners (and superadmins acting as an owner) working in the manager workspace. */
export async function requireManager() {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in');
  if (!user.emailVerifiedAt) redirect('/appointments');

  if (user.isSuperAdmin || hasRole(user, 'ADMIN')) {
    const owner = await selectedOwnerForSuperAdmin();
    if (!owner) redirect('/admin');
    return ownerContext(user, owner);
  }

  if (!hasRole(user, 'OWNER')) {
    redirect(homePathForUser(user));
  }

  return ownerContext(user, user);
}

/** Owners can manage only after one property is verified by an admin. */
export async function requireVerifiedOwner() {
  const context = await requireManager();
  if (context.isSuperAdmin || hasRole(context.user, 'ADMIN')) return context;

  const verified = await context.db.property.count({
    where: { verification: 'VERIFIED', archivedAt: null },
  });
  if (verified === 0) {
    redirect('/properties');
  }

  return context;
}

async function impersonatedTenantUser(user: SessionUser): Promise<SessionUser | null> {
  if (!user.isSuperAdmin && !hasRole(user, 'ADMIN')) return null;

  const store = await cookies();
  const targetId = store.get(ACTIVE_TENANT_COOKIE)?.value;
  if (!targetId) return null;

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    include: {
      roles: true,
      tenancies: {
        where: { status: 'ACTIVE' },
        include: { owner: true },
        orderBy: { createdAt: 'asc' },
      },
      vendors: {
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!target) {
    store.delete(ACTIVE_TENANT_COOKIE);
    return null;
  }
  return target;
}

/** The signed-in account plus the user whose tenant-facing pages are being viewed. */
export async function getActingUser(): Promise<{
  user: SessionUser;
  actingUser: SessionUser;
  isImpersonating: boolean;
} | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const target = await impersonatedTenantUser(user);
  if (target) return { user, actingUser: target, isImpersonating: true };
  return { user, actingUser: user, isImpersonating: false };
}

export async function requireTenant() {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in');
  if (!user.emailVerifiedAt) redirect('/appointments');

  const target = await impersonatedTenantUser(user);
  const identityUser = target ?? user;
  const portalUser = { id: identityUser.id, name: identityUser.name };
  const tenant = identityUser.tenancies.length > 0 ? identityUser.tenancies[0] : null;
  const isImpersonating = Boolean(target);

  return {
    user,
    identityUser,
    portalUser,
    tenant,
    isImpersonating,
    owner: tenant?.owner ?? null,
    ownerUserId: tenant?.ownerUserId ?? portalUser.id,
    timezone: tenant?.owner.timezone ?? identityUser.timezone,
    db: scopedDb(tenant?.ownerUserId ?? portalUser.id),
  };
}

/** Portal pages that only make sense once the account has a lease. */
export async function requireTenantWithLease() {
  const context = await requireTenant();
  if (!context.tenant) redirect('/portal');
  return {
    ...context,
    tenant: context.tenant,
    owner: context.tenant.owner,
  };
}

export async function requireVendor() {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in');
  if (!user.emailVerifiedAt) redirect('/appointments');

  if (!hasRole(user, 'VENDOR') || user.vendors.length === 0) {
    redirect(homePathForUser(user));
  }

  const vendor = user.vendors[0];
  return {
    user,
    vendor,
    vendorIds: user.vendors.map((entry) => entry.id),
  };
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in');
  if (!user.isSuperAdmin) {
    redirect(homePathForUser(user));
  }
  return user;
}

/** Platform console access: the unique superadmin or any ADMIN. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in');
  if (!user.emailVerifiedAt) redirect('/appointments');
  if (!user.isSuperAdmin && !hasRole(user, 'ADMIN')) {
    redirect(homePathForUser(user));
  }
  return user;
}

/** Any verified account is a standard user and may browse rentals and apply. */
export async function requireApplicant(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in');
  if (!user.emailVerifiedAt) redirect('/appointments');
  const target = await impersonatedTenantUser(user);
  const actingUser = target ?? user;
  if (!actingUser.emailVerifiedAt) redirect('/appointments');
  return actingUser;
}

export async function requireRealtor(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in');
  if (!user.emailVerifiedAt) redirect('/appointments');
  if (!user.isSuperAdmin && !hasRole(user, 'ADMIN') && !hasRole(user, 'REALTOR')) {
    redirect(homePathForUser(user));
  }
  return user;
}
