# Authorization

The platform has one account table (`User`) and four extra capabilities. A user can
hold several of them at once.

## Roles

| Role                   | Stored as                                       | Home                     |
| ---------------------- | ----------------------------------------------- | ------------------------ |
| Platform administrator | `User.isSuperAdmin = true` or `UserRole(ADMIN)` | `/admin`                 |
| Owner                  | `UserRole(role = OWNER)`                        | `/dashboard`             |
| Realtor                | `UserRole(role = REALTOR)`                      | `/realtor`               |
| Vendor                 | `UserRole(role = VENDOR)` + a `Vendor` record   | `/vendor`                |
| Standard user          | a verified account with no extra role           | `/listings` or `/portal` |

Every verified account is a **standard user** and can browse rentals, apply for a
home, and use the tenant portal once it has an active lease. Tenant access is not a
role. New sign-ups stay `PENDING` until the user clicks the emailed verification
link; unverified users can sign in but only reach `/appointments`.

A platform administrator can grant or remove OWNER/VENDOR/ADMIN/REALTOR roles from
`/admin`; clearing every checkbox leaves a standard user. The superadmin row is
protected. `homePathForUser` picks the first available surface in this order:
superadmin/admin, owner, realtor, vendor, an active lease (`/portal`), then
`/listings`.

Owners are platform-level. A property belongs to exactly one owner through
`Property.ownerUserId`; there is no organization or membership layer.

## Ownership isolation

Every owner-owned table carries `ownerUserId` (properties, units, leases, charges,
payments, adjustments, maintenance, work orders, tenants, tenant invitations).
`Vendor` is platform-wide and has no `ownerUserId`; every owner reads the same
directory.
Data access goes through `scopedDb(ownerUserId)` from `src/lib/db/scoped.ts`:

- `findMany`, `findFirst`, `findFirstOrThrow`, `count`, `aggregate`, `groupBy`,
  `updateMany`, `deleteMany` get `ownerUserId` injected into `where`.
- `create` / `createMany` get `ownerUserId` injected into `data`.
- `findUnique`, `update`, `delete`, and `upsert` **throw**. They cannot be scoped by
  a query hook, so the codebase uses `findFirst`/`updateMany`/`deleteMany` instead.

The bare `@/lib/db` client may only be imported by:

- `src/lib/db.ts` and `src/lib/db/**`,
- `src/lib/auth/**` (session and invitation resolution happen before an owner is
  known),
- `src/app/(auth)/**`, `src/app/onboarding/**`, `src/app/admin/**`,
  `src/app/api/cron/**`,
- `src/lib/domain/vendors.ts` (the shared vendor directory),
- `src/lib/domain/vendor-portal.ts` (queries are filtered by the signed-in vendor's
  `Vendor.userId`),
- `prisma/**`.

`tests/isolation.test.ts` proves that a scoped client cannot read, count, update, or
list records from another owner.

## Guard functions

- `requireManager()` — owner workspace. Owners get `scopedDb(user.id)`. A superadmin
  or ADMIN gets the owner selected by the `rm_owner` cookie (set from `/admin`) or the
  first owner in the system.
- `requireVerifiedOwner()` — every management surface except Properties. An owner
  with no `VERIFIED` property is redirected to `/properties` with an explanation;
  admins/superadmins bypass the check.
- `requireTenant()` — tenant portal. Uses the first active `Tenant` record of the
  signed-in user and scopes the client to that owner.
- `requireVendor()` — vendor portal. Returns all `Vendor` records of the signed-in
  user; work-order queries are filtered by those vendor ids.
- `requireAdmin()` — platform console. Both the unique superadmin and any ADMIN can
  use it; the superadmin row cannot be edited or deleted by anyone.
- `requireRealtor()` — realtor workspace; only properties with `realtorUserId` set to
  the signed-in realtor are listed.
- `requireApplicant()` — logged-in tenants may browse listings and submit
  applications without needing an active lease.
- `requireSuperAdmin()` — only for operations that must remain unique to the
  superadmin.

Every page layout and every server action calls the appropriate guard. A mutation
never relies on the UI hiding a control.

## Property verification

New properties start as `PENDING`. Only the platform console (`/admin`) can mark a
property `VERIFIED` or `REJECTED`. Publishing, leasing, viewing slots, and rental
applications all require a verified property. Until an owner owns at least one
verified property, `requireVerifiedOwner()` locks tenants, leases, rent, maintenance,
showings, applications, messages, and vendors. Self-occupied properties are not part
of CasaSettle.

## Sessions

Sessions are database-backed and custom (no Auth.js):

- Sign-in creates a random 32-byte token. Only its SHA-256 hash is stored in
  `Session.tokenHash`; the raw token goes into the `rm_session` cookie.
- The cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, valid for 12 hours, and marked
  `Secure` when `SESSION_COOKIE_SECURE=true`.
- `getSessionUser()` returns the user with roles, tenant records, and vendor records.
  Disabled accounts and expired sessions get no user.
- Sign-out deletes the session row, the cookie, and the superadmin's `rm_owner`
  selection.
- Unverified accounts (`emailVerifiedAt = null`) cannot sign in; they can resend the
  link from `/check-email`.
- Accounts with no workspace yet (for example a tenant who has not been invited by an
  owner) land on `/onboarding`.
- Passwords are hashed with Argon2id (`@noble/hashes`, pure JavaScript, so it runs
  on Cloudflare Workers) and stored as PHC-encoded strings.
- Failed sign-ins are rate limited per email: 5 failures per 15 minutes.

## Tests

- `tests/isolation.test.ts` — scopedDb filters and refuses unsafe operations.
- `tests/rate-limit.test.ts` — login throttling.
- `e2e/auth.spec.ts` — owner, tenant, vendor, superadmin, approval, invitations.
