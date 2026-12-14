import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireManager } from '@/lib/auth/session';
import { getProperty } from '@/lib/domain/properties';
import {
  easternDateKey,
  formatSlotLabel,
  listShowingBlocks,
  slotTimeLabel,
} from '@/lib/domain/viewings';
import { listUnitEvents } from '@/lib/domain/unit-events';
import { PUBLISH_PLATFORMS } from '@/lib/domain/publications';
import { formatDate, formatMoney } from '@/lib/domain/dates';
import {
  archivePropertyAction,
  createUnavailableAction,
  publishPropertyAction,
  removeUnitEventAction,
  resubmitPropertyAction,
  setShowingsPublicAction,
  setUnitStatusAction,
  updatePropertyAddressAction,
  updatePropertyListingAction,
} from '../../property-actions';
import { removeBlockAction } from '../../showings-actions';
import { ShowingCalendar } from '@/components/showing-calendar';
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
import { REQUEST_STATUS_LABEL, VERIFICATION_LABEL, centsToInput, mediaUrl } from '@/lib/labels';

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
  const edit = searchParam(query, 'edit') ?? '';
  const property = await getProperty(context.db, id);
  if (!property) notFound();
  if (property.type !== 'RENTAL') {
    redirect('/properties');
  }

  const [blocks, events, applications, requests, publications] = await Promise.all([
    listShowingBlocks(property.id, new Date(), new Date(Date.now() + 90 * 86_400_000)),
    listUnitEvents(property.id, new Date(), new Date(Date.now() + 90 * 86_400_000)),
    context.db.application.findMany({
      where: { propertyId: property.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    context.db.maintenanceRequest.findMany({
      where: { propertyId: property.id, status: { in: ['OPEN', 'IN_PROGRESS'] } },
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    context.db.listingPublication.findMany({
      where: { propertyId: property.id },
      orderBy: { publishedAt: 'desc' },
    }),
  ]);

  const unit = property.units[0];
  const today = easternDateKey(new Date());
  const unavailable = [
    ...blocks.map((block) => ({
      kind: 'block' as const,
      id: block.id,
      startsAt: block.startsAt,
      endsAt: block.endsAt,
      label: block.note || 'Blocked',
      recurrence: block.recurrence,
      seriesId: block.seriesId,
      unit: null as string | null,
    })),
    ...events.map((event) => ({
      kind: 'event' as const,
      id: event.id,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      label: event.title,
      unit: event.unit?.label ?? null,
      seriesId: null,
      recurrence: 'NONE',
    })),
  ]
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .slice(0, 8);
  const activeLease = property.units
    .flatMap((item) => item.leases)
    .find((lease) => lease.status === 'ACTIVE');

  return (
    <>
      <PageHeader
        title={property.name}
        subtitle={`${property.addressLine1}, ${property.city}, ${property.region} ${property.postalCode}`}
        actions={
          <Link href="/properties" className={secondaryButtonClass}>
            Back to properties
          </Link>
        }
      />
      <Alert error={searchParam(query, 'error')} ok={searchParam(query, 'ok')} />

      {property.verification !== 'VERIFIED' ? (
        <Card
          title={
            property.verification === 'REJECTED' ? 'Verification rejected' : 'Pending verification'
          }
          className="mb-6 bg-amber-50"
        >
          <p className="text-sm text-slate-700">
            {property.verification === 'REJECTED'
              ? (property.rejectionReason ??
                'This property could not be verified. Update the details and resubmit.')
              : 'New properties are reviewed manually. Fill in the listing now; tenant, lease, rent, showings, and application management unlock after the first property is verified.'}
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

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card
            title="Address"
            className="bg-slate-50"
            actions={
              edit === 'address' ? null : (
                <Link
                  href={`/properties/${property.id}?edit=address`}
                  className="text-sm underline"
                >
                  Edit
                </Link>
              )
            }
          >
            {edit === 'address' ? (
              <form action={updatePropertyAddressAction} className="grid gap-4 sm:grid-cols-6">
                <input type="hidden" name="propertyId" value={property.id} />
                <Field label="Street address" className="sm:col-span-6">
                  <input
                    name="addressLine1"
                    defaultValue={property.addressLine1}
                    required
                    className={inputClass}
                  />
                </Field>
                <Field label="City" className="sm:col-span-2">
                  <input name="city" defaultValue={property.city} required className={inputClass} />
                </Field>
                <Field label="Region / state" className="sm:col-span-2">
                  <input
                    name="region"
                    defaultValue={property.region}
                    required
                    className={inputClass}
                  />
                </Field>
                <Field label="Postal code" className="sm:col-span-2">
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
                  className="sm:col-span-6"
                >
                  <input
                    name="alias"
                    defaultValue={property.name}
                    maxLength={80}
                    className={inputClass}
                  />
                </Field>
                <div className="flex flex-wrap gap-3 sm:col-span-6">
                  <SubmitButton className={buttonClass} pendingLabel="Saving…">
                    Save address
                  </SubmitButton>
                  <Link href={`/properties/${property.id}`} className={secondaryButtonClass}>
                    Cancel
                  </Link>
                </div>
              </form>
            ) : (
              <div className="text-sm text-slate-700">
                <p className="font-medium">{property.addressLine1}</p>
                <p>
                  {property.city}, {property.region} {property.postalCode}
                </p>
                <p className="mt-2 text-slate-500">Alias: {property.name}</p>
              </div>
            )}
          </Card>

          <Card
            title="Rental listing"
            className="bg-slate-50"
            actions={
              edit === 'listing' ? null : (
                <Link
                  href={`/properties/${property.id}?edit=listing`}
                  className="text-sm underline"
                >
                  Edit
                </Link>
              )
            }
          >
            {edit === 'listing' ? (
              <form
                action={updatePropertyListingAction}
                encType="multipart/form-data"
                className="grid gap-4 sm:grid-cols-2"
              >
                <input type="hidden" name="propertyId" value={property.id} />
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
                <Field label="Add photos" hint="Images up to 10 MB each.">
                  <input
                    name="photos"
                    type="file"
                    accept="image/*"
                    multiple
                    className={inputClass}
                  />
                </Field>
                <Field label="Add or replace video" hint="Video up to 50 MB.">
                  <input name="video" type="file" accept="video/*" className={inputClass} />
                </Field>
                <div className="flex flex-wrap gap-3 sm:col-span-2">
                  <SubmitButton className={buttonClass} pendingLabel="Uploading…">
                    Save listing
                  </SubmitButton>
                  <Link href={`/properties/${property.id}`} className={secondaryButtonClass}>
                    Cancel
                  </Link>
                </div>
              </form>
            ) : (
              <div className="text-sm text-slate-700">
                <p>
                  {unit?.bedrooms ?? property.bedrooms} bd · {unit?.bathrooms ?? property.bathrooms}{' '}
                  ba · {formatMoney(unit?.rentAmountCents ?? property.rentAmountCents)}/mo ·{' '}
                  {property.petsAllowed ? 'Pets allowed' : 'No pets'}
                </p>
                {property.description ? (
                  <p className="mt-2 whitespace-pre-line text-slate-600">{property.description}</p>
                ) : (
                  <p className="mt-2 text-slate-500">No description yet.</p>
                )}
                {property.photoUrls.length > 0 ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {property.photoUrls.map((key) => (
                      <img
                        key={key}
                        src={mediaUrl(key)}
                        alt={property.name}
                        className="h-28 w-full rounded-md object-cover"
                      />
                    ))}
                  </div>
                ) : null}
                {property.videoUrl ? (
                  <p className="mt-3">
                    <a
                      href={mediaUrl(property.videoUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      Watch video tour
                    </a>
                  </p>
                ) : null}
              </div>
            )}
          </Card>

          {property.verification === 'VERIFIED' ? (
            <Card title="Publish" className="bg-sky-50">
              <form action={publishPropertyAction} className="grid gap-4">
                <input type="hidden" name="propertyId" value={property.id} />
                <div className="flex flex-wrap gap-4">
                  {PUBLISH_PLATFORMS.map((platform) => (
                    <label key={platform.value} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="platforms"
                        value={platform.value}
                        defaultChecked
                      />
                      {platform.label}
                    </label>
                  ))}
                </div>
                <div>
                  <SubmitButton className={buttonClass} pendingLabel="Publishing…">
                    Publish to selected platforms
                  </SubmitButton>
                </div>
                <p className="text-xs text-slate-600">
                  CasaSettle publishes instantly. External platforms need `PUBLISH_WEBHOOK_URL`
                  configured and appear as pending until the integration returns a link. Click again
                  to refresh.
                </p>
              </form>

              <div className="mt-4 border-t border-sky-200 pt-4">
                <p className="text-sm font-medium text-slate-700">Published</p>
                {publications.length === 0 ? (
                  <p className="mt-1 text-sm text-slate-600">Not published yet.</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm text-slate-700">
                    {publications.map((publication) => (
                      <li key={publication.id} className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {PUBLISH_PLATFORMS.find((item) => item.value === publication.platform)
                            ?.label ?? publication.platform}
                        </span>
                        <Badge tone={publication.status === 'PUBLISHED' ? 'green' : 'amber'}>
                          {publication.status.toLowerCase()}
                        </Badge>
                        <span className="text-slate-500">
                          {publication.publishedAt.toISOString().slice(0, 10)}
                        </span>
                        {publication.url ? (
                          publication.url.startsWith('/') ? (
                            <Link href={publication.url} className="underline">
                              Open
                            </Link>
                          ) : (
                            <a
                              href={publication.url}
                              target="_blank"
                              rel="noreferrer"
                              className="underline"
                            >
                              Open
                            </a>
                          )
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          ) : (
            <Card title="Publish" className="bg-amber-50">
              <p className="text-sm text-slate-700">
                Publishing is locked until an administrator verifies this property. Pending
                properties cannot be published, leased, or booked for showings.
              </p>
            </Card>
          )}

          <Card title="Status" className="bg-emerald-50">
            <div className="flex flex-wrap items-center gap-3 text-sm">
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
              <Badge
                tone={
                  property.verification !== 'VERIFIED'
                    ? 'amber'
                    : activeLease
                      ? 'green'
                      : unit?.status === 'OFF_MARKET'
                        ? 'gray'
                        : 'blue'
                }
              >
                {property.verification !== 'VERIFIED'
                  ? 'Not rentable'
                  : activeLease
                    ? 'Rented'
                    : unit?.status === 'OFF_MARKET'
                      ? 'Off-market'
                      : 'Available'}
              </Badge>
              <Badge
                tone={publications.some((item) => item.status === 'PUBLISHED') ? 'green' : 'gray'}
              >
                {publications.some((item) => item.status === 'PUBLISHED')
                  ? 'Published externally'
                  : 'Not published externally'}
              </Badge>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white px-3 py-2">
              <div>
                <p className="text-sm font-medium text-slate-700">Availability</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeLease
                    ? 'Availability is locked while there is an active tenant. Remove the tenant to change it.'
                    : unit?.status === 'OFF_MARKET'
                      ? 'This property is off-market and not available for new rentals.'
                      : 'This property is available for rent.'}
                </p>
              </div>
              {!activeLease && unit ? (
                <form action={setUnitStatusAction}>
                  <input type="hidden" name="propertyId" value={property.id} />
                  <input type="hidden" name="unitId" value={unit.id} />
                  <input
                    type="hidden"
                    name="status"
                    value={unit.status === 'OFF_MARKET' ? 'AVAILABLE' : 'OFF_MARKET'}
                  />
                  <SubmitButton className={secondaryButtonClass} pendingLabel="Updating…">
                    {unit.status === 'OFF_MARKET' ? 'Mark available' : 'Mark off-market'}
                  </SubmitButton>
                </form>
              ) : null}
            </div>

            <div className="mt-4">
              {activeLease ? (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div>
                    <p className="text-sm font-medium text-slate-700">Tenant</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {activeLease.tenant.name} · {activeLease.tenant.email}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {formatDate(activeLease.startDate)} → {formatDate(activeLease.endDate)} ·{' '}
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
                            · {REQUEST_STATUS_LABEL[request.status]} ·{' '}
                            {request.tenant?.name ?? 'Owner'}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-slate-600">
                    Vacant. Applications appear here as they arrive.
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
                          <td className="px-2 py-2 text-slate-600">
                            {application.status.toLowerCase()}
                          </td>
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
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Public calendar" className="bg-slate-50">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-700">Public showing calendar</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {property.showingsEnabled
                    ? 'This property is listed publicly and accepts showing bookings.'
                    : 'Only properties with a public calendar appear on the public site.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={property.showingsEnabled ? 'green' : 'gray'}>
                  {property.showingsEnabled ? 'Public' : 'Private'}
                </Badge>
                {property.showingsEnabled ? (
                  <Link href={`/calendar/${property.id}`} className="text-sm underline">
                    View public calendar
                  </Link>
                ) : null}
                <form action={setShowingsPublicAction}>
                  <input type="hidden" name="propertyId" value={property.id} />
                  <input
                    type="hidden"
                    name="enabled"
                    value={property.showingsEnabled ? 'false' : 'true'}
                  />
                  <input type="hidden" name="returnTo" value={`/properties/${property.id}`} />
                  <SubmitButton
                    className={secondaryButtonClass}
                    disabled={!property.showingsEnabled && property.verification !== 'VERIFIED'}
                  >
                    {property.showingsEnabled ? 'Make private' : 'Open to public'}
                  </SubmitButton>
                </form>
              </div>
            </div>
          </Card>

          <div>
            <h3 className="mb-3 font-serif text-lg font-semibold text-slate-900">
              Showing calendar
            </h3>
            <ShowingCalendar
              propertyId={property.id}
              month={searchParam(query, 'month')}
              date={searchParam(query, 'date')}
              basePath={`/properties/${property.id}`}
              mode="owner"
              layout="stacked"
            />
          </div>

          <Card title="Unavailable time & events" className="bg-slate-50">
            <form action={createUnavailableAction} className="grid gap-3">
              <input type="hidden" name="propertyId" value={property.id} />
              <Field label="Unit (optional)">
                <select name="unitId" defaultValue={unit?.id ?? ''} className={inputClass}>
                  {property.units.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Title (optional)"
                hint="Leave blank to block the time. Add a title to create a unit event."
              >
                <input name="title" placeholder="Inspection, repairs…" className={inputClass} />
              </Field>
              <Field label="Date">
                <input
                  name="date"
                  type="date"
                  defaultValue={today}
                  required
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="From">
                  <input
                    name="startTime"
                    type="time"
                    step={1800}
                    defaultValue="09:00"
                    required
                    className={inputClass}
                  />
                </Field>
                <Field label="To">
                  <input
                    name="endTime"
                    type="time"
                    step={1800}
                    defaultValue="17:00"
                    required
                    className={inputClass}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Repeat">
                  <select name="recurrence" defaultValue="NONE" className={inputClass}>
                    <option value="NONE">Does not repeat</option>
                    <option value="WEEKLY">Weekly</option>
                  </select>
                </Field>
                <Field label="Until">
                  <input name="repeatUntil" type="date" className={inputClass} />
                </Field>
              </div>
              <Field label="Note (optional)">
                <input name="note" className={inputClass} />
              </Field>
              <SubmitButton className={buttonClass} pendingLabel="Adding…">
                Add unavailable time
              </SubmitButton>
            </form>

            {unavailable.length > 0 ? (
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {unavailable.map((item) => (
                  <li
                    key={`${item.kind}-${item.id}`}
                    className="flex flex-wrap items-start justify-between gap-2"
                  >
                    <span>
                      <span className="font-medium">
                        {item.kind === 'event' ? item.label : 'Blocked'}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {item.kind === 'event' && item.unit ? `${item.unit} · ` : ''}
                        {formatSlotLabel(item.startsAt)} – {slotTimeLabel(item.endsAt)}
                        {item.kind === 'block' && item.recurrence === 'WEEKLY' ? ' · Weekly' : ''}
                        {item.kind === 'block' && item.label !== 'Blocked'
                          ? ` · ${item.label}`
                          : ''}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      {item.kind === 'block' ? (
                        <>
                          {item.seriesId ? (
                            <form action={removeBlockAction}>
                              <input type="hidden" name="propertyId" value={property.id} />
                              <input type="hidden" name="blockId" value={item.id} />
                              <input
                                type="hidden"
                                name="returnTo"
                                value={`/properties/${property.id}`}
                              />
                              <input type="hidden" name="series" value="true" />
                              <SubmitButton className="text-xs text-rose-700 underline">
                                Remove series
                              </SubmitButton>
                            </form>
                          ) : null}
                          <form action={removeBlockAction}>
                            <input type="hidden" name="propertyId" value={property.id} />
                            <input type="hidden" name="blockId" value={item.id} />
                            <input
                              type="hidden"
                              name="returnTo"
                              value={`/properties/${property.id}`}
                            />
                            <SubmitButton className="text-xs text-slate-600 underline">
                              Remove
                            </SubmitButton>
                          </form>
                        </>
                      ) : (
                        <form action={removeUnitEventAction}>
                          <input type="hidden" name="propertyId" value={property.id} />
                          <input type="hidden" name="eventId" value={item.id} />
                          <SubmitButton className="text-xs text-rose-700 underline">
                            Remove
                          </SubmitButton>
                        </form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        </div>
      </div>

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
