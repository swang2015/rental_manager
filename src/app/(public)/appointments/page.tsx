import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getActingUser } from '@/lib/auth/session';
import { formatSlotLabel, listAppointmentsForUser } from '@/lib/domain/viewings';
import { Badge, Card, PageHeader } from '@/components/ui';

export default async function MyAppointmentsPage() {
  const session = await getActingUser();
  if (!session) redirect('/sign-in?returnTo=%2Fappointments');
  const user = session.actingUser;

  const appointments = await listAppointmentsForUser(user.id);

  return (
    <>
      <PageHeader
        title="My appointments"
        subtitle="Upcoming and past showings booked with your email."
      />
      {!user.emailVerifiedAt ? (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your account is not verified yet. You can view appointments, but other features unlock
          after you click the verification link sent to your email.{' '}
          <a href="/check-email" className="font-medium underline">
            Send verification
          </a>
        </div>
      ) : null}
      <Card title="Showings">
        {appointments.length === 0 ? (
          <p className="text-sm text-slate-600">
            No appointments yet. <Link href="/listings">Browse rentals</Link> to book a showing.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {appointments.map((appointment) => (
              <div
                key={appointment.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-medium">{appointment.property.name}</p>
                  <p className="text-sm text-slate-600">
                    {formatSlotLabel(appointment.slot.startsAt)} ·{' '}
                    {appointment.property.addressLine1}, {appointment.property.city}
                  </p>
                </div>
                <Badge tone={appointment.status === 'BOOKED' ? 'green' : 'gray'}>
                  {appointment.status === 'BOOKED' ? 'Confirmed' : appointment.status.toLowerCase()}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
      <p className="mt-4 text-sm text-slate-500">
        To change or cancel a showing, use the link in your confirmation email.
      </p>
    </>
  );
}
