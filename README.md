# CasaSettle

A rental property management platform that connects property owners, tenants,
and vendors:

- **Owner workspace** — rental properties, tenants, leases, rent
  ledger, maintenance, vendors, and the operations dashboard.
- **Tenant portal** — available rentals, showings, and applications before a
  lease; after signing, lease summary and history, rent and payment history,
  maintenance requests, and contact details.
- **Vendor portal** — work orders assigned to the vendor, with status updates and
  a job history.

Vendors are a **platform-wide directory**: the same contractor can serve several
owners. Owners pick from the directory when they create a work order, and the
vendor whose trade matches the maintenance category is suggested first.

One email address can hold several extra roles at once (owner, realtor, vendor,
and/or admin). Tenant access is standard for every verified account.
There is no organization layer: each property belongs to exactly one owner, and
every owner sees only their own portfolio.

Out of scope for this release: online payment collection, email/SMS delivery,
accounting reports, document e-signature, mobile apps, and a public listing site.

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS 4
- PostgreSQL 17 + Prisma 6 (driver adapter + Hyperdrive on Cloudflare)
- Custom database sessions (Argon2id + `rm_session` cookie)
- Cloudflare Workers via `@opennextjs/cloudflare`
- Vitest (unit/integration) and Playwright (end-to-end)

## Prerequisites

- Node.js 20+
- pnpm 10+
- PostgreSQL 14+ (developed against 17)

## Setup

```bash
pnpm install

createdb rental_manager
createdb rental_manager_test

cp .env.example .env        # set DATABASE_URL and CRON_SECRET
cp .env.test.example .env.test   # point DATABASE_URL at rental_manager_test

pnpm db:generate
pnpm db:migrate             # or: pnpm db:deploy on a fresh database
pnpm db:seed                # optional demo data
pnpm dev
```

Open <http://localhost:3000>. The first account you register at `/sign-up` becomes the
platform administrator (superadmin) and is active immediately. Every later sign-up
creates a tenant account that stays inactive until the user clicks the verification
link sent to their email (default timezone US Eastern). Locally, without a mail
provider, the link is printed to the server console and shown on `/check-email`.

If PostgreSQL was installed with Homebrew and is not on `PATH`:

```bash
export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"
```

### Environment variables

| Variable                                                  | Purpose                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`                                            | PostgreSQL connection string                                                   |
| `APP_URL`                                                 | Public base URL, used for links                                                |
| `CRON_SECRET`                                             | Bearer token for `/api/cron/generate-charges`                                  |
| `SESSION_COOKIE_SECURE`                                   | Set `true` behind HTTPS so the session cookie is `Secure`                      |
| `RESEND_API_KEY`                                          | Resend API key used to send verification emails; required in production        |
| `EMAIL_FROM`                                              | Verified sender, e.g. `CasaSettle.com <noreply@yourdomain.com>`                |
| `EMAIL_DELIVERY`                                          | Optional. Set `console` to log emails instead of sending (development/tests)   |
| `S3_BUCKET` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Private bucket for application documents (R2/S3)                               |
| `S3_ENDPOINT` / `S3_REGION` / `S3_FORCE_PATH_STYLE`       | Endpoint settings; R2 needs `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE=true`       |
| `SUPPORT_EMAIL` / `SUPPORT_NAME`                          | Shared support mailbox copied on every message thread                          |
| `INBOUND_DOMAIN`                                          | Subdomain with Resend receiving MX records, e.g. `reply.yourdomain.com`        |
| `RESEND_WEBHOOK_SECRET`                                   | Signing secret of the `email.received` webhook                                 |
| `PUBLISH_WEBHOOK_URL` / `PUBLISH_WEBHOOK_TOKEN`           | Optional: external listing-publishing webhook; respond with `{ "url": "..." }` |

### Required production variables

Email delivery (Resend) and application-document storage (S3/R2) are required in
production. Set them on the Railway service, or in `.env` for a self-hosted Node
deployment:

```bash
RESEND_API_KEY=...
EMAIL_FROM="CasaSettle.com <noreply@yourdomain.com>"
APP_URL=https://<your-domain>

# Shared inbox copied on every owner/tenant/vendor conversation.
SUPPORT_EMAIL=support@yourdomain.com
SUPPORT_NAME="CasaSettle.com Support"

# Resend receiving (so email replies are archived in the app).
INBOUND_DOMAIN=reply.yourdomain.com
RESEND_WEBHOOK_SECRET=whsec_...

S3_BUCKET=...
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com   # R2
S3_REGION=auto
S3_FORCE_PATH_STYLE=true
```

- `EMAIL_FROM` must use a domain verified in Resend. Until then Resend only
  delivers to your own account email.
- `APP_URL` is used for verification, password-setup, appointment and application
  links in emails; it must be the public URL.
- Keep the S3/R2 bucket **private**. Documents are served only through the
  authenticated download route; make sure public access is disabled.
- Local development without these values: emails are logged to the console and
  shown on `/check-email`, and uploaded documents go to `./.uploads`.

### Demo data

`pnpm db:seed` is idempotent. All demo accounts use the password `password123`.

| Account               | Role                                               |
| --------------------- | -------------------------------------------------- |
| `admin@rental.test`   | Platform administrator (superadmin)                |
| `owner@rental.test`   | Owner of Maple Court and Harbor View               |
| `tenant@rental.test`  | Tenant in Maple Court 1A                           |
| `vendor@rental.test`  | Vendor (Vic Plumbing Co.), assigned one work order |
| `realtor@rental.test` | Realtor, assigned Maple Court showings             |
| `admin2@rental.test`  | Admin (same console access as the superadmin)      |

The seed creates overdue, partially paid, and paid charges, an in-progress rental
maintenance request, and a `Pending Duplex` property so the admin verification
queue has an example.

### Accounts and roles

1. The **first** account created at `/sign-up` is the **platform administrator**
   (`isSuperAdmin`).
2. After that, every `/sign-up` creates a **standard user** with no role picker.
   Every verified account can browse rentals, apply for a home, and use the tenant
   portal once it has an active lease. The account is `PENDING` until the user clicks
   the link in the verification email. Unverified users can still sign in to view
   their appointments, but other pages redirect them back to `/appointments`.
   New accounts use US Eastern time by default; the link lasts 24 hours and can be
   resent from `/check-email`.
3. The administrator invites **owner, realtor, vendor, or admin** users from
   **/admin → Invite user** by email and role. The invitation email is sent
   automatically and expires after 3 days. Pending invitations are listed and can be
   deleted; re-sending the same invitation expires the previous link. The
   administrator can change any non-superadmin account's extra roles; clearing all
   checkboxes leaves that account as a standard user.
4. Owners invite tenants from **Tenants**. These links are copied and sent manually;
   they also expire after 3 days. Accepting creates the owner's tenant record but
   grants no extra role — tenant access is standard for every account.
5. Vendors are platform-wide: the administrator invites them or grants the vendor
   role to a registered account, and every owner sees the same directory. Owners
   cannot edit vendor profiles.
6. A superadmin can open any owner's workspace with full permissions from
   `/admin`; the portal switcher returns to the admin portal.
7. One email can hold several **extra** roles (owner, realtor, vendor, admin). Tenant
   access is implicit; the portal switcher jumps between the workspaces the account
   can enter.
8. Administrators **deactivate** accounts instead of deleting them. A deactivated
   account is signed out immediately and can be reactivated later without losing its
   properties or history.
9. From `/account` users can edit their name, phone, and timezone, and request an
   email change. The address only changes after the new inbox opens a confirmation
   link; that also verifies the new address and signs out existing sessions.

The current release resets the old organization-based schema (see the init
migration). Existing organization data is intentionally discarded; after
deploying, the first sign-up creates the new administrator.

### Property verification

Properties are the unit of trust on CasaSettle:

1. Every property an owner adds starts as `PENDING`. Each property is one rental home;
   there is no separate unit entry. Owners can edit the listing but cannot publish,
   lease, schedule showings, or accept applications until it is verified.
2. An admin or superadmin approves or rejects it in **/admin → Property
   verification**. Rejections carry a reason the owner can see.
3. Until an owner has at least one `VERIFIED` property, the owner workspace is
   locked: only **Properties** is available, and every other management page
   redirects back with an explanation. Admin/superadmin bypass this lock.
4. Rejected properties can be edited and **resubmitted** from the property page.

Public listings, leases, showing slots, and rental applications all require
`verification = VERIFIED`. A property is only visible on the public site — and only
accepts showing bookings — after the owner opens its showing calendar
(`showingsEnabled = true`).

## Scripts

| Command                | What it does                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm dev`             | Development server                                                                       |
| `pnpm build`           | Production build                                                                         |
| `pnpm start`           | Serve the production build                                                               |
| `pnpm typecheck`       | `tsc --noEmit`                                                                           |
| `pnpm lint`            | ESLint                                                                                   |
| `pnpm test`            | Vitest unit and integration tests                                                        |
| `pnpm test:e2e`        | Playwright suite (resets and seeds the test database; uses your installed Google Chrome) |
| `pnpm db:migrate`      | Create/apply migrations in development                                                   |
| `pnpm db:deploy`       | Apply migrations in production                                                           |
| `pnpm db:seed`         | Seed demo data                                                                           |
| `pnpm db:test:prepare` | Apply migrations to the test database                                                    |

## Project layout

```text
prisma/                 schema, migrations, seed
src/app/(auth)/         sign-in, sign-up, accept invitation
src/app/(manager)/      owner workspace for rental properties
src/app/portal/         tenant portal (guarded layout)
src/app/vendor/         vendor portal (guarded layout)
src/app/admin/          platform administration (superadmin only)
src/app/onboarding/     pending account / waiting-for-invite screen
src/app/api/cron/       scheduled charge generation
src/lib/auth/           sessions, passwords, invitations, rate limit
src/lib/db.ts           lazy Prisma client for Node and Workers
src/lib/db/             scopedDb owner isolation
src/lib/domain/         business rules and queries
src/lib/labels.ts       status labels and display helpers
wrangler.jsonc          Cloudflare Worker + Hyperdrive config
open-next.config.ts     OpenNext adapter config
tests/                  Vitest suites
e2e/                    Playwright suites
docs/                   authorization, invitations, billing
```

## Listings, showings, and applications

- CasaSettle manages **rental properties only**: everything added under **Properties**
  is a rental. Self-occupied homes live in a separate product and are not shown or
  managed here.
- **Properties → Add** collects only the address. The property page uses an **Edit**
  mode for the address and the rental listing, so records stay read-only until the
  owner chooses to change them.
- Photos and videos upload to the private R2/S3 bucket under `properties/<id>/` and
  are served from `/media/...`; application documents stay private.
- **Publish** only controls external rental platforms. Pick one or more platforms and
  publish in one click; external platforms return a link from the optional
  `PUBLISH_WEBHOOK_URL`, otherwise they stay `pending`. Internal `/listings` show
  verified rentals whose owner has opened the property's showing calendar.
- Owners may have several properties, and only the ones they open are public. Open a
  property from **Showings** or the property page to list it publicly; closing it
  hides the listing and its calendar without deleting existing slots or appointments.
- Showing slots are generated automatically from **7:30 AM to 7:30 PM Eastern** every
  30 minutes. Owners can **block** unavailable ranges (optionally weekly recurring)
  from the property calendar or the property page; blocked ranges remove open slots
  and cannot be booked. Owners can also add **unit events** such as inspections or
  repairs — an event also removes availability for its time range.
- Every property has its own public **showing calendar**, embedded on the listing page
  at `/listings/<propertyId>` and available standalone at `/calendar/<propertyId>`.
  Booking happens directly on the calendar; the confirmation/reminder email contains a
  manage link to reschedule or cancel.
- Tenants can apply for an available rental from a listing. The application collects
  income/employer details and uploads a pay stub, government ID, and credit report.
  Documents go to a private S3/R2 bucket (or `./.uploads` locally).
- Owners review applications under **Applications**; approving one creates a tenant
  record and a **draft lease** for the property, and emails the applicant.
- **Realtor assignment is currently disabled** in the property UI; the role remains
  for future use.
- **Messages** gives owners, tenants, and vendors a shared email thread. Every message
  is emailed to all participants (To/CC) with a stable subject; replies use the
  `reply+<token>@INBOUND_DOMAIN` address, so Reply All keeps everyone — including the
  `SUPPORT_EMAIL` mailbox — in the same thread, and inbound replies are archived in
  the app. Admins can reply with built-in support templates.
- To enable receiving, add the MX records Resend shows for `INBOUND_DOMAIN`, create an
  `email.received` webhook pointing at `https://<domain>/api/email/inbound`, and set
  `RESEND_WEBHOOK_SECRET`. Without it, replies stay in participants' mailboxes only.
- `ADMIN` has the same console access as the superadmin (accounts, roles, owners,
  vendors). The superadmin account is unique and cannot be edited or deleted; admins
  can grant the ADMIN role and delete other accounts.

## Key rules

- Every owner-owned query goes through `scopedDb(ownerUserId)`. Vendors are global
  and are deliberately not scoped; the directory lives in `src/lib/domain/vendors.ts`. Direct
  `@/lib/db` imports outside auth/db/cron modules fail lint. See
  [docs/authorization.md](docs/authorization.md).
- Every mutation is a server action that re-checks the caller's role and ownership.
- Action feedback is a flash notification, not `?ok=` / `?error=` query strings. It
  appears as a toast, clears on the next page, and expires after 3 minutes.
- One active lease per unit is enforced by a partial unique index, not only by
  application code.
- Charges are generated idempotently per lease per month; payment and adjustment
  amounts never exceed the outstanding balance. See [docs/billing.md](docs/billing.md).
- Invitations are links copied by the owner or administrator; no email is sent. See
  [docs/tenant-invitations.md](docs/tenant-invitations.md).

## Deploy to Cloudflare Workers

The app runs on Cloudflare Workers through
[`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare). PostgreSQL stays on
your existing provider; Workers reach it through
[Hyperdrive](https://developers.cloudflare.com/hyperdrive/), and Prisma uses the
`@prisma/adapter-pg` driver adapter (one client per request).

**Requirements**

- Cloudflare **Workers Paid**. Argon2id at 19 MiB / 2 iterations needs more than the
  free plan's 10 ms CPU budget. The default paid limit is 30 s per request.
- A PostgreSQL database reachable from Cloudflare (Neon, Supabase, RDS, etc.).
  Cloudflare does not host PostgreSQL.
- `wrangler` authenticated: `pnpm exec wrangler login`.

**1. Create the Hyperdrive config**

```bash
pnpm exec wrangler hyperdrive create rentease \
  --connection-string="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require"
```

Copy the printed id into `wrangler.jsonc` (`hyperdrive[0].id`), replacing
`REPLACE_WITH_HYPERDRIVE_ID`.

**2. Apply migrations to the production database**

Migrations run from your machine or CI, not from the Worker:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require" \
  pnpm db:deploy
```

Load demo data only if you want it:

```bash
DATABASE_URL="..." pnpm db:seed
```

**3. Set runtime secrets**

```bash
pnpm exec wrangler secret put CRON_SECRET
pnpm exec wrangler secret put SESSION_COOKIE_SECURE   # value: true
```

`DATABASE_URL` is **not** used in production; the Worker gets its connection string
from the `HYPERDRIVE` binding.

**4. Deploy**

```bash
pnpm deploy          # build + deploy
# or:
pnpm build:cf
pnpm exec wrangler deploy
```

Use `--keep-vars` if you manage variables in the dashboard and don't want a deploy
to remove them: `pnpm exec opennextjs-cloudflare deploy -- --keep-vars`.

**Local preview in the Workers runtime**

```bash
cp .dev.vars.example .dev.vars   # set your local connection string
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="postgresql://USER:PASSWORD@localhost:5432/rental_manager?schema=public"
pnpm preview
# http://localhost:8787
```

The exported variable is needed by the OpenNext preview helper; `.dev.vars` is read by
Wrangler for the rest of the bindings. Local Postgres must accept the username/password
(Homebrew's default trust auth ignores the password, but Wrangler requires one in the
URL).

**Scheduled charge generation**

The worker has no `scheduled` handler. Add a tiny separate Worker with a Cron Trigger
that calls the endpoint, or use any external scheduler:

```ts
export default {
  async scheduled(_event, env, ctx) {
    const month = new Date().toISOString().slice(0, 7);
    ctx.waitUntil(
      fetch(`https://your-app.workers.dev/api/cron/generate-charges?month=${month}`, {
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      }),
    );
  },
} satisfies ExportedHandler<{ CRON_SECRET: string }>;
```

```jsonc
{ "triggers": { "crons": ["0 1 * * *"] } }
```

The endpoint is idempotent, so retries and manual reruns are safe.

**Backups and rollback**

Back up with `pg_dump` on a schedule and before every deploy. Roll back by deploying a
previous Worker version (`wrangler rollback`) or the previous build. Migrations are
additive in this release; if a rollback requires reversing one, restore the matching
database backup rather than editing applied migration history.

**Smoke-check after deploy**

Sign in as an owner, open the dashboard and rent ledger, sign in as a tenant, and open
`/portal/rent`.

### Node / container deployment (alternative)

The same build still runs on Node 20+: set `DATABASE_URL`, `APP_URL`,
`CRON_SECRET`, and `SESSION_COOKIE_SECURE=true`, then run `pnpm db:deploy`,
`pnpm build`, and `pnpm start` behind HTTPS.

## Deploy to Railway

The repository includes a `Dockerfile` and `railway.json`, so Railway builds the app
as a plain Node service. Cloudflare/Hyperdrive is not involved on this path: the app
reads `DATABASE_URL` directly, and migrations run as the pre-deploy command.

**1. Create the project**

- In Railway, **New Project → Deploy from GitHub repo** and pick `rental_manager`.
- Add a database: **New → Database → Add PostgreSQL**.

**2. Set the app service variables**

| Variable                | Value                                                           |
| ----------------------- | --------------------------------------------------------------- |
| `DATABASE_URL`          | `${{Postgres.DATABASE_URL}}` (reference the Postgres service)   |
| `APP_URL`               | `https://<your-domain>` — set it after step 3, then redeploy    |
| `SESSION_COOKIE_SECURE` | `true`                                                          |
| `CRON_SECRET`           | long random string, e.g. `openssl rand -hex 32`                 |
| `RESEND_API_KEY`        | Resend API key (verify your sending domain in Resend first)     |
| `EMAIL_FROM`            | Verified sender, e.g. `CasaSettle.com <noreply@yourdomain.com>` |
| `S3_BUCKET`             | Private bucket for application documents (R2 or S3)             |
| `S3_ACCESS_KEY_ID`      | Bucket access key                                               |
| `S3_SECRET_ACCESS_KEY`  | Bucket secret key                                               |
| `S3_ENDPOINT`           | R2 endpoint, e.g. `https://<account>.r2.cloudflarestorage.com`  |
| `S3_REGION`             | `auto` for R2                                                   |
| `S3_FORCE_PATH_STYLE`   | `true` for R2/MinIO                                             |

Verification email uses [Resend](https://resend.com) over HTTPS. Add your domain in
Resend and set `EMAIL_FROM` to an address on it; until a domain is verified you can
only send to your own Resend account email. Do not set `EMAIL_DELIVERY=console` in
production — sign-up will fail if no API key is configured.

`railway.json` configures the rest:

- build: `Dockerfile` (`prisma generate` + `next build`)
- pre-deploy: `pnpm db:deploy`, so migrations apply before the new release starts
- start: `pnpm start`, which binds `0.0.0.0` on Railway's `PORT`
- health check: `/api/health` (returns 503 until `SELECT 1` succeeds)

**3. Generate a domain**

**Settings → Networking → Generate Domain**, then copy the URL into `APP_URL` and
redeploy. Open `https://<domain>/sign-up` to create the administrator account, then
use `/admin` to change roles or invite an owner. Sign in later at
`https://<domain>/sign-in`.

Demo data is optional: run `pnpm db:seed` once against the Railway database (from a
one-off shell or `DATABASE_URL=<public URL> pnpm db:seed` from your machine).

**4. Scheduled charge generation (optional)**

Create a second service from the same repository (same image; no public domain
needed), give it the same `APP_URL` and `CRON_SECRET`, and configure it as a cron
job with schedule `0 1 * * *` and command:

```bash
node scripts/generate-charges.mjs
```

The script calls `/api/cron/generate-charges` with the bearer secret and exits, so the
cron service does not run the web server. The endpoint is idempotent; reruns are safe.

**Railway CLI shortcut**

```bash
railway login
railway link                                  # select the project
railway variables --set "CRON_SECRET=$(openssl rand -hex 32)"
railway up                                    # build and deploy this directory
```

`pnpm deploy` still targets Cloudflare Workers; the Docker path is independent.

## Test coverage map

| Capability                            | Automated coverage                                                    |
| ------------------------------------- | --------------------------------------------------------------------- |
| Owner isolation                       | `tests/isolation.test.ts`                                             |
| Authentication, approval, and portals | `tests/rate-limit.test.ts`, `e2e/auth.spec.ts`                        |
| Portfolio and leases                  | `tests/lease.test.ts`, `e2e/manager.spec.ts`                          |
| Rent billing                          | `tests/billing.test.ts`, `tests/dates.test.ts`, `e2e/manager.spec.ts` |
| Tenant portal and maintenance         | `e2e/portal.spec.ts`                                                  |
| Vendor portal and work orders         | `e2e/portal.spec.ts`                                                  |
| Invitations                           | `e2e/auth.spec.ts`, `e2e/manager.spec.ts`                             |
