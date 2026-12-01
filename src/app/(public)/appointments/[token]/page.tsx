import Link from 'next/link';
import {
  formatSlotLabel,
  getAppointmentByToken,
  listOpenSlotsForProperty,
  slotTimeLabel,
} from '@/lib/domain/viewings';
import { cancelAction, rescheduleAction } from '../actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Card,
  Field,
  PageHeader,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export default async function ManageAppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const appointment = await getAppointmentByToken(token);

  if (!appointment) {
    return (
      <Card title="Appointment not found">
        <p className="text-sm text-slate-600">
          This link is not valid. <Link href="/listings">Browse rentals</Link> to book a new viewing.
        </p>
      </Card>
    );
  }

  const slots =
    appointment.status === 'BOOKED'
      ? (await listOpenSlotsForProperty(appointment.propertyId)).filter(
          (slot) => slot.id !== appointment.slotId,
        )
      : [];

  return (
    <>
      <PageHeader
        title="Your viewing"
        subtitle={`${appointment.property.name} · ${appointment.property.addressLine1}, ${appointment.property.city}`}
        actions={
          <Link href="/listings" className={secondaryButtonClass}>
            Browse rentals
          </Link>
        }
      />
      <Alert
        error={searchParam(query, 'error')}
        ok={searchParam(query, 'ok')}
      />

      <Card title={formatSlotLabel(appointment.slot.startsAt)} className="mb-6">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Status</dt>
            <dd>{appointment.status === 'BOOKED' ? 'Confirmed' : appointment.status.toLowerCase()}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Name</dt>
            <dd>{appointment.name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd>{appointment.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Property</dt>
            <dd>
              <Link href={`/listings/${appointment.propertyId}`} className="underline">
                {appointment.property.name}
              </Link>
            </dd>
          </div>
        </dl>
      </Card>

      {appointment.status === 'BOOKED' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Change the time">
            {slots.length === 0 ? (
              <p className="text-sm text-slate-600">No other times are available right now.</p>
            ) : (
              <form action={rescheduleAction} className="grid gap-3">
                <input type="hidden" name="token" value={token} />
                <Field label="New 30-minute slot">
                  <select name="slotId" required defaultValue="" className={inputClass}>
                    <option value="" disabled>
                      Choose a time
                    </option>
                    {slots.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {formatSlotLabel(slot.startsAt)}
                      </option>
                    ))}
                  </select>
                </Field>
                <SubmitButton className={buttonClass} pendingLabel="Rescheduling…">
                  Reschedule viewing
                </SubmitButton>
              </form>
            )}
          </Card>

          <Card title="Cancel">
            <p className="mb-3 text-sm text-slate-600">
              Cancelling frees the slot for someone else.
            </p>
            <form action={cancelAction}>
              <input type="hidden" name="token" value={token} />
              <SubmitButton
                className="text-sm text-rose-700 underline"
                confirm="Cancel this viewing?"
              >
                Cancel viewing
              </SubmitButton>
            </form>
          </Card>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          This appointment is {appointment.status.toLowerCase()}. Book another time from the{' '}
          <Link href={`/listings/${appointment.propertyId}`} className="underline">
            listing
          </Link>
          .
        </p>
      )}

      <p className="mt-6 text-xs text-slate-500">
        Tip: {slotTimeLabel(appointment.slot.startsAt)} Eastern · 30 minutes
      </p>
    </>
  );
}
