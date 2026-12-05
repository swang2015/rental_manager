import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireManager } from '@/lib/auth/session';
import { getProperty } from '@/lib/domain/properties';
import {
  listRealtors,
  listSlots,
  listAppointmentsForProperties,
  formatSlotLabel,
} from '@/lib/domain/viewings';
import { formatDate, formatMoney } from '@/lib/domain/dates';
import {
  archivePropertyAction,
  resubmitPropertyAction,
  updatePropertyAction,
} from '../../property-actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Badge,
  Card,
  EmptyRow,
  Field,
  PageHeader,
  Table,
  TextLink,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';
import { REQUEST_STATUS_LABEL, VERIFICATION_LABEL, centsToInput } from '@/lib/labels';

export default async function PropertyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireManager();
  const { id } = await params;
  const query = await searchParams;
  const property = await getProperty(context.db, id);
  if (!property) notFound();
  if (property.type !== 'RENTAL') {
    redirect('/properties?error=Self-occupied%20properties%20are%20managed%20separately.');
  }

  const [realtors, slots, appointments, applications, requests] = await Promise.all([
    listRealtors(),
    listSlots([property.id]),
    listAppointmentsForProperties([property.id]),
    context.db.application.findMany({
      where: { propertyId: property.id },
      include: { applicant: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    context.db.maintenanceRequest.findMany({
      where: { propertyId: property.id, status: { in: ['OPEN', 'IN_PROGRESS'] } },
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const unit = property.units[0];
  const activeLease = property.units
    .flatMap((item) => item.leases)
    .find((lease) => lease.status === 'ACTIVE');

  return (
    <>
      <PageHeader
        title={property.name}
        subtitle={`${property.addressLine1}, ${property.city}, ${property.region} ${property.postalCode}`}
        actions={
          <>
            <Badge
              tone={
                property.verification === 'VERIFIED'
                  ? 'green'
                  : property.verification === 'REJECTED'
                    ? 'red'
                    : 'amber'
              }
            >
              {VERIFICATION_LABEL[property.verification] ?? property.verification}
            </Badge>
            {property.published ? (
              <Link href={`/listings/${property.id}`} className={secondaryButtonClass}>
                View public listing
              </Link>
            ) : null}
            <Link href="/properties" className={secondaryButtonClass}>
              Back to properties
            </Link>
          </>
        }
      />
      <Alert error={searchParam(query, 'error')} ok={searchParam(query, 'ok')} />

      {property.verification !== 'VERIFIED' ? (
        <Card
          title={
            property.verification === 'REJECTED' ? 'Verification rejected' : 'Pending verification'
          }
          className="mb-6"
        >
          <p className="text-sm text-slate-600">
            {property.verification === 'REJECTED'
              ? (property.rejectionReason ??
                'This property could not be verified. Update the details and resubmit.')
              : 'New properties are reviewed manually. You can fill in the listing now; tenant, lease, rent, showings, and application management unlock after the first property is verified.'}
          </p>
          {property.verification === 'REJECTED' ? (
            <form action={resubmitPropertyAction} className="mt-3">
              <input type="hidden" name="propertyId" value={property.id} />
              <SubmitButton className={secondaryButtonClass}>
                Resubmit for verification
              </SubmitButton>
            </form>
          ) : null}
        </Card>
      ) : null}

      <form action={updatePropertyAction} className="mb-6 grid gap-6">
        <input type="hidden" name="propertyId" value={property.id} />

        <Card title="Address">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Street address" className="sm:col-span-2">
              <input
                name="addressLine1"
                defaultValue={property.addressLine1}
                required
                className={inputClass}
              />
            </Field>
            <Field label="City">
              <input name="city" defaultValue={property.city} required className={inputClass} />
            </Field>
            <Field label="Region / state">
              <input name="region" defaultValue={property.region} required className={inputClass} />
            </Field>
            <Field label="Postal code">
              <input
                name="postalCode"
                defaultValue={property.postalCode}
                required
                className={inputClass}
              />
            </Field>
            <Field
              label="Alias / note (optional)"
              hint="Defaults to street + city. Up to 80 characters."
              className="sm:col-span-2"
            >
              <input
                name="alias"
                defaultValue={property.name}
                maxLength={80}
                className={inputClass}
              />
            </Field>
          </div>
        </Card>

        <Card title="Rental listing">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bedrooms">
              <input
                name="bedrooms"
                type="number"
                min="0"
                defaultValue={unit?.bedrooms ?? property.bedrooms}
                required
                className={inputClass}
              />
            </Field>
            <Field label="Bathrooms">
              <input
                name="bathrooms"
                type="number"
                min="0"
                step="0.5"
                defaultValue={unit?.bathrooms ?? property.bathrooms}
                required
                className={inputClass}
              />
            </Field>
            <Field label="Monthly rent">
              <input
                name="rentAmount"
                defaultValue={centsToInput(unit?.rentAmountCents ?? property.rentAmountCents)}
                required
                className={inputClass}
              />
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                name="petsAllowed"
                value="true"
                defaultChecked={property.petsAllowed}
              />
              Pets allowed
            </label>
            <Field label="Description" className="sm:col-span-2">
              <textarea
                name="description"
                rows={4}
                defaultValue={property.description ?? ''}
                className={inputClass}
              />
            </Field>
            <Field label="Photo URLs" hint="One image URL per line." className="sm:col-span-2">
              <textarea
                name="photoUrls"
                rows={3}
                defaultValue={property.photoUrls.join('\n')}
                className={inputClass}
              />
            </Field>
            <Field label="Video URL" className="sm:col-span-2">
              <input
                name="videoUrl"
                defaultValue={property.videoUrl ?? ''}
                className={inputClass}
              />
            </Field>
            <Field label="Realtor">
              <select
                name="realtorUserId"
                defaultValue={property.realtorUserId ?? ''}
                className={inputClass}
              >
                <option value="">No realtor</option>
                {realtors.map((realtor) => (
                  <option key={realtor.id} value={realtor.id}>
                    {realtor.name} · {realtor.email}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                name="published"
                value="true"
                defaultChecked={property.published}
                disabled={property.verification !== 'VERIFIED'}
              />
              Published on the public listings page
              {property.verification !== 'VERIFIED' ? ' (requires verification)' : ''}
            </label>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4">
            <SubmitButton className={buttonClass} pendingLabel="Saving…">
              Save property
            </SubmitButton>
            <span className="text-xs text-slate-500">
              The rental and address are one listing; no separate unit entry is needed.
            </span>
          </div>
        </Card>
      </form>

      <Card
        title={`Showings (${slots.length} upcoming)`}
        className="mb-6"
        actions={
          <Link href="/showings" className={secondaryButtonClass}>
            Manage showings
          </Link>
        }
      >
        <Table head={['When', 'Status', 'Booked by']}>
          {slots.length === 0 ? (
            <EmptyRow colSpan={3}>No upcoming showing slots.</EmptyRow>
          ) : (
            slots.slice(0, 6).map((slot) => (
              <tr key={slot.id}>
                <td className="px-2 py-2">{formatSlotLabel(slot.startsAt)}</td>
                <td className="px-2 py-2">
                  <Badge tone={slot.status === 'OPEN' ? 'blue' : 'green'}>
                    {slot.status === 'OPEN' ? 'Open' : 'Booked'}
                  </Badge>
                </td>
                <td className="px-2 py-2 text-slate-600">
                  {slot.appointments[0]
                    ? `${slot.appointments[0].name} · ${slot.appointments[0].email}`
                    : '—'}
                </td>
              </tr>
            ))
          )}
        </Table>
        {appointments.length > 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            Next appointment: {formatSlotLabel(appointments[0].slot.startsAt)} with{' '}
            {appointments[0].name}.
          </p>
        ) : null}
      </Card>

      <Card title={activeLease ? 'Rented' : 'Available'}>
        {activeLease ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <p className="text-sm font-medium text-slate-700">Tenant</p>
              <p className="mt-1 text-sm text-slate-600">
                {activeLease.tenant.name} · {activeLease.tenant.email}
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Lease {formatDate(activeLease.startDate)} → {formatDate(activeLease.endDate)} ·{' '}
                {formatMoney(activeLease.rentAmountCents)}/mo
              </p>
              <Link
                href={`/leases/${activeLease.id}`}
                className="mt-2 inline-block text-sm underline"
              >
                Open lease
              </Link>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-700">Open maintenance</p>
              {requests.length === 0 ? (
                <p className="mt-1 text-sm text-slate-600">No open requests.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-sm text-slate-600">
                  {requests.map((request) => (
                    <li key={request.id}>
                      <Link href={`/maintenance/${request.id}`} className="underline">
                        {request.category}
                      </Link>{' '}
                      · {REQUEST_STATUS_LABEL[request.status]} · {request.tenant?.name ?? 'Owner'}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm text-slate-600">
              This property is not rented. Applications appear here as they arrive.
            </p>
            <Table head={['Applicant', 'Status', 'Submitted', '']}>
              {applications.length === 0 ? (
                <EmptyRow colSpan={4}>No applications yet.</EmptyRow>
              ) : (
                applications.map((application) => (
                  <tr key={application.id}>
                    <td className="px-2 py-2">
                      <TextLink href={`/applications/${application.id}`}>
                        {application.firstName} {application.lastName}
                      </TextLink>
                    </td>
                    <td className="px-2 py-2 text-slate-600">{application.status.toLowerCase()}</td>
                    <td className="px-2 py-2 text-slate-600">
                      {application.createdAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Link href={`/applications/${application.id}`} className="text-sm">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </Table>
          </div>
        )}
      </Card>

      <div className="mt-6 flex flex-wrap gap-4 text-sm">
        <form action={archivePropertyAction}>
          <input type="hidden" name="propertyId" value={property.id} />
          <SubmitButton
            className="text-sm text-rose-700 underline"
            confirm="Archive this property? It disappears from active lists."
          >
            Archive property
          </SubmitButton>
        </form>
      </div>
    </>
  );
}
