import Link from 'next/link';
import { requireVerifiedOwner } from '@/lib/auth/session';
import { listProperties } from '@/lib/domain/properties';
import { formatSlotLabel, listAppointmentsForProperties, listSlots } from '@/lib/domain/viewings';
import { setShowingsPublicAction } from '../property-actions';
import { searchParam } from '@/lib/actions/helpers';
import { Alert, Badge, Card, EmptyRow, PageHeader, Table } from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export default async function ViewingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVerifiedOwner();
  const params = await searchParams;
  const properties = (await listProperties(context.db, { type: 'RENTAL' })).filter(
    (property) => property.verification === 'VERIFIED',
  );
  const ids = properties.map((property) => property.id);
  const [slots, appointments] = await Promise.all([
    listSlots(ids),
    listAppointmentsForProperties(ids),
  ]);

  return (
    <>
      <PageHeader
        title="Showings"
        subtitle="Pick a property to open its calendar, add 30-minute times by clicking, and block dates you cannot show."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title="Showing calendars" className="mb-6">
        {properties.length === 0 ? (
          <p className="text-sm text-slate-600">
            Verify a rental property before opening its showing calendar.
          </p>
        ) : (
          <>
            <Table head={['Property', 'Visibility', 'Calendar', '']}>
              {properties.map((property) => (
                <tr key={property.id}>
                  <td className="px-2 py-2">{property.name}</td>
                  <td className="px-2 py-2">
                    <Badge tone={property.showingsEnabled ? 'green' : 'gray'}>
                      {property.showingsEnabled ? 'Public' : 'Private'}
                    </Badge>
                  </td>
                  <td className="px-2 py-2 text-slate-600">
                    <Link href={`/showings/${property.id}`} className="underline">
                      Manage calendar
                    </Link>
                    {property.showingsEnabled ? (
                      <>
                        {' · '}
                        <Link href={`/calendar/${property.id}`} className="underline">
                          Public view
                        </Link>
                      </>
                    ) : null}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <form action={setShowingsPublicAction}>
                      <input type="hidden" name="propertyId" value={property.id} />
                      <input
                        type="hidden"
                        name="enabled"
                        value={property.showingsEnabled ? 'false' : 'true'}
                      />
                      <input type="hidden" name="returnTo" value="/showings" />
                      <SubmitButton className="text-sm underline">
                        {property.showingsEnabled ? 'Make private' : 'Open to public'}
                      </SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </Table>
            <p className="mt-3 text-xs text-slate-500">
              Only properties opened here appear on the public listings and showing calendars. You
              can still prepare slots while a property stays private.
            </p>
          </>
        )}
      </Card>

      <Card title={`Upcoming slots (${slots.length})`} className="mb-6">
        <Table head={['When', 'Property', 'Status', 'Booked by']}>
          {slots.length === 0 ? (
            <EmptyRow colSpan={4}>No upcoming slots.</EmptyRow>
          ) : (
            slots.map((slot) => (
              <tr key={slot.id}>
                <td className="px-2 py-2">{formatSlotLabel(slot.startsAt)}</td>
                <td className="px-2 py-2 text-slate-600">{slot.property.name}</td>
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
      </Card>

      <Card title={`Upcoming appointments (${appointments.length})`}>
        <Table head={['When', 'Property', 'Name', 'Email']}>
          {appointments.length === 0 ? (
            <EmptyRow colSpan={4}>No appointments booked yet.</EmptyRow>
          ) : (
            appointments.map((appointment) => (
              <tr key={appointment.id}>
                <td className="px-2 py-2">{formatSlotLabel(appointment.slot.startsAt)}</td>
                <td className="px-2 py-2 text-slate-600">{appointment.property.name}</td>
                <td className="px-2 py-2">{appointment.name}</td>
                <td className="px-2 py-2 text-slate-600">{appointment.email}</td>
              </tr>
            ))
          )}
        </Table>
      </Card>
    </>
  );
}
