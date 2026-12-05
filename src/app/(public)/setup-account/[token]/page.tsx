import Link from 'next/link';
import { getSetupUser } from '@/lib/domain/viewings';
import { setupAccountAction } from '../actions';
import { searchParam } from '@/lib/actions/helpers';
import { Alert, Card, Field, buttonClass, inputClass } from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export default async function SetupAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const user = await getSetupUser(token);

  if (!user) {
    return (
      <Card title="Setup link unavailable">
        <p className="text-sm text-slate-600">
          This link has expired or was already used. Book a showing again or{' '}
          <Link href="/check-email">request a new link</Link>.
        </p>
      </Card>
    );
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Set up your account</h1>
      <p className="mb-4 text-sm text-slate-600">
        Choose a password for {user.email}. You can then sign in to see your showings and applications.
      </p>
      <Alert error={searchParam(query, 'error')} />
      <Card>
        <form action={setupAccountAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          <Field label="Password" hint="At least 8 characters.">
            <input
              name="password"
              type="password"
              required
              autoComplete="new-password"
              className={inputClass}
            />
          </Field>
          <Field label="Confirm password">
            <input
              name="confirm"
              type="password"
              required
              autoComplete="new-password"
              className={inputClass}
            />
          </Field>
          <SubmitButton className={`${buttonClass} w-full`} pendingLabel="Saving…">
            Save password and sign in
          </SubmitButton>
        </form>
      </Card>
    </>
  );
}
