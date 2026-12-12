import Link from 'next/link';
import { getPasswordResetUser } from '@/lib/auth/password-reset';
import { resetPasswordAction } from '../../password-reset-actions';
import { Card, Field, PageHeader, buttonClass, inputClass } from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getPasswordResetUser(token);

  if (!user) {
    return (
      <>
        <PageHeader title="Reset your password" />
        <Card title="This link is not valid">
          <p className="text-sm text-slate-600">
            The reset link is invalid, expired, or was already used.
          </p>
          <p className="mt-4 text-sm">
            <Link href="/forgot-password" className="font-medium text-sky-800 underline">
              Request a new reset link
            </Link>
          </p>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Choose a new password" subtitle={user.email} />
      <Card title="New password">
        <form action={resetPasswordAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          <Field label="New password" hint="At least 8 characters.">
            <input
              name="password"
              type="password"
              required
              autoComplete="new-password"
              className={inputClass}
            />
          </Field>
          <Field label="Confirm new password">
            <input
              name="confirmPassword"
              type="password"
              required
              autoComplete="new-password"
              className={inputClass}
            />
          </Field>
          <SubmitButton className={`${buttonClass} w-full`} pendingLabel="Saving…">
            Save new password
          </SubmitButton>
        </form>
        <p className="mt-4 text-sm text-slate-600">
          <Link href="/sign-in" className="font-medium text-sky-800 underline">
            Back to sign in
          </Link>
        </p>
      </Card>
    </>
  );
}
