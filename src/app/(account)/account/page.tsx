import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { updateAccountAction } from './actions';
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
  const user = await getSessionUser();
  if (!user) redirect('/sign-in?returnTo=%2Faccount');
  const params = await searchParams;

  return (
    <>
      <PageHeader
        title="Your account"
        subtitle="Update the name, phone number, and timezone used across CasaSettle."
      />
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

      <Card title="Profile" className="mb-6">
        <form action={updateAccountAction} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <input name="name" defaultValue={user.name} required className={inputClass} />
          </Field>
          <Field label="Email" hint="Contact support to change the email on your account.">
            <input
              value={user.email}
              readOnly
              className={`${inputClass} bg-slate-100 text-slate-500`}
            />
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

      <div className="grid gap-6 sm:grid-cols-2">
        <Card title="Roles">
          <div className="flex flex-wrap gap-2">
            {user.roles.length === 0 ? (
              <span className="text-sm text-slate-500">No roles assigned yet.</span>
            ) : (
              user.roles.map((role) => (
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
