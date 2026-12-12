import Link from 'next/link';
import { requestPasswordResetAction } from '../password-reset-actions';
import { searchParam } from '@/lib/actions/helpers';
import { Alert, Card, Field, PageHeader, buttonClass, inputClass } from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const email = searchParam(params, 'email');
  const devLink = searchParam(params, 'link');

  return (
    <>
      <PageHeader
        title="Forgot your password?"
        subtitle="Enter your email and we will send a link to choose a new password."
      />
      <Alert
        ok={
          email
            ? 'If an account exists for that email, a password reset link is on its way.'
            : undefined
        }
      />

      {email ? (
        <Card title="Check your email">
          <p className="text-sm text-slate-600">
            The link expires in 60 minutes. If you do not see the email, check your spam folder or
            request another link.
          </p>
          {devLink ? (
            <p className="mt-4 text-sm">
              <Link href={devLink} className="font-medium text-sky-800 underline">
                Open the reset link (development)
              </Link>
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/forgot-password" className="text-sm text-slate-600 underline">
              Send another link
            </Link>
            <Link href="/sign-in" className="text-sm text-slate-600 underline">
              Back to sign in
            </Link>
          </div>
        </Card>
      ) : (
        <Card title="Send a reset link">
          <form action={requestPasswordResetAction} className="space-y-4">
            <Field label="Email">
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                className={inputClass}
              />
            </Field>
            <SubmitButton className={`${buttonClass} w-full`} pendingLabel="Sending…">
              Send reset link
            </SubmitButton>
          </form>
          <p className="mt-4 text-sm text-slate-600">
            Remembered it?{' '}
            <Link href="/sign-in" className="font-medium text-sky-800 underline">
              Sign in
            </Link>
          </p>
        </Card>
      )}
    </>
  );
}
