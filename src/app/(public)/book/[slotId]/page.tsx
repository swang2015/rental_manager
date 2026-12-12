import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { formatSlotLabel, getSlotForBooking } from '@/lib/domain/viewings';
import { bookSlotAction } from '../actions';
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
import { PasswordInput } from '@/components/password-input';

export default async function BookViewingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slotId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slotId } = await params;
  const query = await searchParams;
  const slot = await getSlotForBooking(slotId);
  if (!slot) notFound();

  const user = await getSessionUser();

  return (
    <>
      <PageHeader
        title="Book a showing"
        subtitle={`${slot.property.name} · ${slot.property.addressLine1}, ${slot.property.city}`}
        actions={
          <Link href={`/listings/${slot.propertyId}`} className={secondaryButtonClass}>
            Back to listing
          </Link>
        }
      />
      <Alert error={searchParam(query, 'error')} />

      <Card title={formatSlotLabel(slot.startsAt)}>
        <form action={bookSlotAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="slotId" value={slot.id} />
          <Field label="Your name">
            <input name="name" required defaultValue={user?.name ?? ''} className={inputClass} />
          </Field>
          <Field label="Email">
            <input
              name="email"
              type="email"
              required
              defaultValue={user?.email ?? ''}
              className={inputClass}
            />
          </Field>
          <Field label="Phone (optional)">
            <input name="phone" defaultValue={user?.phone ?? ''} className={inputClass} />
          </Field>
          {!user || !user.emailVerifiedAt ? (
            <PasswordInput
              label="Password (for new accounts)"
              hint="At least 8 characters. You can sign in to see this appointment."
              name="password"
              autoComplete="new-password"
            />
          ) : null}
          <Field label="Notes (optional)">
            <input name="notes" className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <SubmitButton className={buttonClass} pendingLabel="Booking…">
              Confirm 30-minute showing
            </SubmitButton>
          </div>
        </form>
        <p className="mt-4 text-sm text-slate-600">
          We will email a confirmation and a link to change or cancel the appointment. If you are
          new, that email also lets you set a password for your account.
        </p>
      </Card>
    </>
  );
}
