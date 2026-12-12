import Link from 'next/link';
import { requireTenant } from '@/lib/auth/session';
import { getTenantHome } from '@/lib/domain/portal';
import { listApplicationsForApplicant } from '@/lib/domain/applications';
import {
  formatSlotLabel,
  listAppointmentsForUser,
  listPublishedProperties,
} from '@/lib/domain/viewings';
import { formatDate, formatMoney } from '@/lib/domain/dates';
import {
  Badge,
  Card,
  PageHeader,
  Stat,
  TextLink,
  buttonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { CHARGE_STATUS_LABEL, chargeStatusTone } from '@/lib/labels';

export default async function PortalHomePage() {
  const context = await requireTenant();

  if (!context.tenant) {
    const [properties, applications, appointments] = await Promise.all([
      listPublishedProperties(),
      listApplicationsForApplicant(context.portalUser.id),
      listAppointmentsForUser(context.portalUser.id),
    ]);
    const now = Date.now();
    const upcoming = appointments.filter(
      (appointment) => appointment.status === 'BOOKED' && appointment.slot.startsAt.getTime() > now,
    );

    return (
      <>
        <PageHeader
          title={`Hello, ${context.portalUser.name}`}
          subtitle="Find a home, book a showing, and track your applications."
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card
            title="Available rentals"
            actions={
              <Link href="/listings" className="text-sm underline">
                Browse all
              </Link>
            }
          >
            {properties.length === 0 ? (
              <p className="text-sm text-slate-600">
                No rentals are open for showings right now. Check back soon.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {properties.slice(0, 3).map((property) => {
                  const available = property.units.filter((unit) => unit.status === 'AVAILABLE');
                  const cheapest =
                    available.length > 0
                      ? Math.min(...available.map((unit) => unit.rentAmountCents))
                      : null;
                  return (
                    <li key={property.id} className="py-3 first:pt-0 last:pb-0">
                      <Link
                        href={`/listings/${property.id}`}
                        className="font-medium text-slate-900 underline"
                      >
                        {property.name}
                      </Link>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {property.addressLine1}, {property.city}
                        {cheapest !== null ? ` · from ${formatMoney(cheapest)}/mo` : ''}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-3 text-xs">
                        <Link href={`/listings/${property.id}`} className="underline">
                          View details
                        </Link>
                        <Link href={`/calendar/${property.id}`} className="underline">
                          Showing calendar
                        </Link>
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Book a showing">
            <p className="text-sm text-slate-600">
              Every property has its own 30-minute showing calendar. Pick a time that works for you.
            </p>
            <p className="mt-4">
              <Link href="/calendar" className={buttonClass}>
                Open showing calendars
              </Link>
            </p>
          </Card>

          <Card
            title="My applications"
            actions={
              <Link href="/my-applications" className="text-sm underline">
                View all
              </Link>
            }
          >
            {applications.length === 0 ? (
              <p className="text-sm text-slate-600">
                No applications yet. <Link href="/listings">Browse rentals</Link> to apply.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {applications.slice(0, 3).map((application) => (
                  <li
                    key={application.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium">{application.property.name}</p>
                      <p className="text-xs text-slate-500">
                        Submitted {application.createdAt.toISOString().slice(0, 10)}
                      </p>
                    </div>
                    <Badge
                      tone={
                        application.status === 'APPROVED'
                          ? 'green'
                          : application.status === 'DECLINED'
                            ? 'red'
                            : 'amber'
                      }
                    >
                      {application.status.toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="My appointments"
            actions={
              <Link href="/appointments" className="text-sm underline">
                View all
              </Link>
            }
          >
            {upcoming.length === 0 ? (
              <p className="text-sm text-slate-600">
                No upcoming showings. <Link href="/calendar">Book a showing</Link>.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcoming.slice(0, 3).map((appointment) => (
                  <li key={appointment.id} className="py-2 first:pt-0 last:pb-0">
                    <p className="font-medium">{appointment.property.name}</p>
                    <p className="text-sm text-slate-600">
                      {formatSlotLabel(appointment.slot.startsAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-500">
              <Link href="/appointments" className={secondaryButtonClass}>
                Manage appointments
              </Link>
            </p>
          </Card>
        </div>
      </>
    );
  }

  const home = await getTenantHome(context.db, context.tenant.id, context.timezone);

  return (
    <>
      <PageHeader title={`Hello, ${context.tenant.name}`} subtitle="Your tenancy at a glance." />

      {home.activeLease ? (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Your unit"
            value={home.activeLease.unit.label}
            hint={home.activeLease.unit.property.name}
          />
          <Stat
            label="Lease ends"
            value={formatDate(home.activeLease.endDate)}
            hint={`Started ${formatDate(home.activeLease.startDate)}`}
          />
          <Stat
            label="Next amount due"
            value={home.nextDue ? formatMoney(home.nextDue.balanceCents) : formatMoney(0)}
            hint={home.nextDue ? `Due ${formatDate(home.nextDue.dueDate)}` : 'Nothing outstanding'}
          />
          <Stat
            label="Outstanding balance"
            value={formatMoney(home.outstanding)}
            hint={
              home.overdue.length > 0 ? `${home.overdue.length} overdue charge(s)` : 'Up to date'
            }
          />
        </div>
      ) : (
        <Card className="mb-6">
          <p className="text-sm">
            You do not have an active lease right now. Your lease history is on the{' '}
            <TextLink href="/portal/lease">lease page</TextLink>.
          </p>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Open maintenance requests"
          actions={<Badge tone="amber">{home.openRequests} open</Badge>}
        >
          <p className="text-sm text-slate-600">
            Report a problem with your unit and follow its progress.
          </p>
          <p className="mt-3 flex flex-wrap gap-3">
            <Link href="/portal/maintenance" className={buttonClass}>
              Maintenance requests
            </Link>
            <Link
              href="/portal/rent"
              className="px-3 py-2 text-sm font-medium text-slate-700 underline"
            >
              View rent history
            </Link>
          </p>
        </Card>

        <Card title="Recent charges">
          {home.leases.length === 0 ? (
            <p className="text-sm text-slate-600">No charges yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {home.overdue.slice(0, 3).map((charge) => (
                <li key={charge.id} className="flex items-center justify-between gap-3">
                  <span>
                    {charge.periodStart.toISOString().slice(0, 7)} · due{' '}
                    {formatDate(charge.dueDate)}
                  </span>
                  <span className="flex items-center gap-2">
                    {formatMoney(charge.balanceCents)}
                    <Badge tone={chargeStatusTone(charge.status)}>
                      {CHARGE_STATUS_LABEL[charge.status]}
                    </Badge>
                  </span>
                </li>
              ))}
              {home.overdue.length === 0 ? (
                <li className="text-slate-600">No overdue charges. Nice.</li>
              ) : null}
            </ul>
          )}
          <p className="mt-3 text-sm">
            <Link href="/portal/rent" className="font-medium text-slate-900 underline">
              Open the full rent ledger
            </Link>
          </p>
        </Card>
      </div>
    </>
  );
}
