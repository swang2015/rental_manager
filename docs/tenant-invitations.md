# Invitations and account approval

1. **Self sign-up** — every `/sign-up` creates a **standard user** with no extra
   role. There is no role picker and the timezone defaults to US Eastern. The account
   stays `PENDING` until the user clicks the verification link sent by email
   (24 hours, resendable from `/check-email`). Clicking it activates the account and
   signs the user in. Standard users can browse rentals, apply, and use the tenant
   portal once leased.
2. **Role changes** — a platform administrator can view every registered account at
   `/admin` and grant or remove OWNER/VENDOR/ADMIN/REALTOR roles. The superadmin
   account is protected. Granting the vendor role creates the platform vendor
   directory entry. Clearing all checkboxes leaves the account as a standard user.
3. **Invitation link** — an administrator invites owners, realtors, vendors, and
   admins; owners invite tenants. The link is copied and sent manually.

The first account ever created at `/sign-up` is different: it becomes the platform
administrator immediately.

## Owner invitations (administrator)

1. Open `/admin`, enter the user's email under **Invite user**, and choose an extra
   role (owner, realtor, vendor, or admin).
2. CasaSettle emails the one-time invitation link automatically.
3. When the user accepts, the role is added to their account and they land on the
   matching workspace.

The link is valid for **3 days**, for that email only, and for a single acceptance.
Pending invitations can be deleted from the admin list; re-sending the same role to
the same email expires the previous link.

## Tenant invitations (owner)

1. Open **Tenants** and enter the tenant's email under **Invite a tenant**.
2. Send the link. Once accepted, the platform creates the owner's `Tenant` record;
   no extra role is added because tenant access is standard for every account.
3. The tenant signs in at `/portal` and sees only their own lease, charges, and
   requests.

## Vendor access (administrator)

Vendors are a platform-wide directory, not an owner's private list.

1. A vendor signs up like everyone else (tenant by default); the administrator can
   then grant the vendor role at `/admin`. Alternatively the administrator invites a
   vendor from `/admin`.
2. Granting the role creates the global `Vendor` record. The administrator fills in
   company, trade, and phone.
3. Every owner sees the same directory at **Vendors** and can pick any vendor when
   creating a work order; the vendor whose trade matches the category is suggested
   first.
4. The vendor signs in at `/vendor` and sees only work orders assigned to them. They
   can move a work order through in progress → resolved → closed and leave notes;
   the owner sees the same status changes.

## One email, several extra roles

Extra-role invitations add OWNER/VENDOR/ADMIN/REALTOR access. Tenant invitations
create the owner's `Tenant` record but add no role, because every verified account
already has standard tenant access. If the email already has an account, the invitee
must enter that account's password to confirm, and existing roles stay in place. A
person can therefore be an owner for their own property and a tenant in someone
else's at the same time; the workspace headers link between portals.

## Security notes

- Invitations are stored as SHA-256 token hashes; the raw token exists only in the
  link.
- `acceptedAt` is set in the same transaction that adds the role and creates the
  tenant/vendor record, so a link cannot be reused.
- An invitation for an existing account requires that account's password.
- Rejecting an account request only deletes users that are still `PENDING`.
- Administrators deactivate accounts instead of deleting them; a deactivated account
  is signed out and can be reactivated later.
- Users can request an email change from `/account`. The address only changes after
  the new address opens the confirmation link; all sessions are then signed out.
- Password reset links are single-use and expire after 60 minutes.

## Common failures

| Message                                           | Cause                                                          |
| ------------------------------------------------- | -------------------------------------------------------------- |
| This invitation is no longer valid.               | Token was already used or never existed.                       |
| This invitation has expired. Ask for a new one.   | More than 3 days old.                                          |
| The password does not match the existing account. | The email is registered; sign in with that account's password. |
| This account is disabled.                         | The administrator disabled the account.                        |

## Data model

`Invitation` stores `email`, `role` (`OWNER`, `TENANT`, or `VENDOR`), `ownerUserId`
(tenant invitations only), `tokenHash`, `expiresAt`, `acceptedAt`, and
`invitedByUserId`. The tenant record is created on acceptance, not when the
invitation is generated. Vendor records are global and keyed by the account.
