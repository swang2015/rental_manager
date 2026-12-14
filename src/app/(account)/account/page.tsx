import { redirect } from 'next/navigation';
import { getActingUser } from '@/lib/auth/session';
import {
  requestEmailChangeAction,
  sendCurrentEmailVerificationAction,
  updateAccountAction,
} from './actions';
import { signOutAction } from '../../session-actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Badge,
  Card,
  Field,
  PageHeader,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getActingUser();
  if (!session) redirect('/sign-in?returnTo=%2Faccount');
  const user = session.actingUser;
  const params = await searchParams;
  const devEmailChangeLink = searchParam(params, 'link');
  const devVerificationLink = searchParam(params, 'verifyLink');

  return (
    <>
      <PageHeader
        title="Your account"
        subtitle="Update the name, phone number, and timezone used across CasaSettle."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title="Profile" className="mb-6">
        <form action={updateAccountAction} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2">
            <input name="name" defaultValue={user.name} required className={inputClass} />
          </Field>
          <Field label="Phone">
            <input name="phone" defaultValue={user.phone ?? ''} className={inputClass} />
          </Field>
          <Field label="Timezone" hint="IANA timezone, e.g. America/New_York.">
            <input name="timezone" defaultValue={user.timezone} required className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <SubmitButton className={buttonClass} pendingLabel="Saving…">
              Save changes
            </SubmitButton>
          </div>
        </form>
      </Card>

      <Card title="Email address" className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <p>
              Current email: <strong className="text-slate-900">{user.email}</strong>
            </p>
            <Badge tone={user.emailVerifiedAt ? 'green' : 'amber'}>
              {user.emailVerifiedAt ? 'Verified' : 'Unverified'}
            </Badge>
          </div>
          {!user.emailVerifiedAt ? (
            <form action={sendCurrentEmailVerificationAction} aria-label="Verify current email">
              <SubmitButton className={secondaryButtonClass} pendingLabel="Sending…">
                Send verification
              </SubmitButton>
            </form>
          ) : null}
        </div>
        {devVerificationLink ? (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Development mode:{' '}
            <a href={devVerificationLink} className="font-medium underline">
              open the verification link
            </a>
          </p>
        ) : null}

        <form action={requestEmailChangeAction} aria-label="Verify new email" className="mt-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <Field label="New email">
              <input
                name="newEmail"
                type="email"
                required
                autoComplete="email"
                className={inputClass}
              />
            </Field>
            <SubmitButton className={secondaryButtonClass} pendingLabel="Sending…">
              Send verification
            </SubmitButton>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            We send a confirmation link. Your email changes only after you open it.
          </p>
        </form>
        {devEmailChangeLink ? (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Development mode:{' '}
            <a href={devEmailChangeLink} className="font-medium underline">
              open the email-change link
            </a>
          </p>
        ) : null}
      </Card>

      <div className="grid gap-6 sm:grid-cols-2">
        <Card title="Extra roles">
          <div className="flex flex-wrap gap-2">
            {user.roles.filter((role) => role.role !== 'TENANT').length === 0 ? (
              <Badge tone="gray">Standard user</Badge>
            ) : (
              user.roles
                .filter((role) => role.role !== 'TENANT')
                .map((role) => (
                  <Badge key={role.role} tone="blue">
                    {role.role.charAt(0) + role.role.slice(1).toLowerCase()}
                  </Badge>
                ))
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Member since {user.createdAt.toISOString().slice(0, 10)}.
          </p>
        </Card>

        <Card title="Session">
          <p className="mb-3 text-sm text-slate-600">
            Sign out of this browser. Sessions also expire automatically after 12 hours.
          </p>
          <form action={signOutAction}>
            <SubmitButton className={secondaryButtonClass}>Sign out</SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
