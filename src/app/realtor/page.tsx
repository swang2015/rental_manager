import { requireRealtor } from '@/lib/auth/session';
import {
  formatSlotLabel,
  listAppointmentsForProperties,
  listRealtorProperties,
  listSlots,
} from '@/lib/domain/viewings';
import { createSlotsAction } from './actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Badge,
  Card,
  EmptyRow,
  Field,
  PageHeader,
  Table,
  buttonClass,
  inputClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export default async function RealtorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireRealtor();
  const params = await searchParams;
  const properties = await listRealtorProperties(user.id);
  const ids = properties.map((property) => property.id);
  const [slots, appointments] = await Promise.all([
    listSlots(ids),
    listAppointmentsForProperties(ids),
  ]);

  return (
    <>
      <PageHeader
        title="Assigned properties"
        subtitle="Manage 30-minute showing slots for the owners who assigned you."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title="Add showing slots" className="mb-6">
        {properties.length === 0 ? (
          <p className="text-sm text-slate-600">
            No properties are assigned to you yet. An owner can assign you from the property page.
          </p>
        ) : (
          <form action={createSlotsAction} className="grid gap-4 sm:grid-cols-5">
            <Field label="Property" className="sm:col-span-2">
              <select name="propertyId" required className={inputClass}>
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name} · {property.owner.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input name="date" type="date" required className={inputClass} />
            </Field>
            <Field label="From">
              <input name="startTime" type="time" step={1800} required className={inputClass} />
            </Field>
            <Field label="To">
              <input name="endTime" type="time" step={1800} required className={inputClass} />
            </Field>
            <div className="sm:col-span-5">
              <SubmitButton className={buttonClass} pendingLabel="Creating…">
                Create 30-minute slots
              </SubmitButton>
            </div>
          </form>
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
                  {slot.appointments[0] ? `${slot.appointments[0].name} · ${slot.appointments[0].email}` : '—'}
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
