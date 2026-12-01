import Link from 'next/link';
import { resendVerificationAction } from '../verification-actions';
import { Alert, Field, buttonClass, inputClass } from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';
import { searchParam } from '@/lib/actions/helpers';
import { shouldShowDevVerificationLink } from '@/lib/auth/verification';

export default async function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const email = searchParam(params, 'email') ?? '';
  const link = searchParam(params, 'link');
  const ok = searchParam(params, 'ok');
  const error = searchParam(params, 'error');
  const showDevLink = Boolean(link) && shouldShowDevVerificationLink();

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Check your email</h1>
      <p className="mb-4 text-sm text-slate-600">
        {email
          ? `We sent a verification link to ${email}. Open it to activate your account.`
          : 'Enter the email you registered with to request a new verification link.'}
      </p>
      <Alert error={error} ok={ok} />

      {showDevLink ? (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Development mode: email delivery is disabled.{' '}
          <a href={link!} className="font-medium underline">
            Open the verification link
          </a>
        </p>
      ) : null}

      <form action={resendVerificationAction} className="space-y-4">
        <Field label="Email">
          <input
            name="email"
            type="email"
            required
            defaultValue={email}
            autoComplete="email"
            className={inputClass}
          />
        </Field>
        <SubmitButton className={`${buttonClass} w-full`} pendingLabel="Sending…">
          Send a new link
        </SubmitButton>
      </form>

      <p className="mt-4 text-sm text-slate-600">
        Already verified?{' '}
        <Link href="/sign-in" className="font-medium text-slate-900">
          Sign in
        </Link>
      </p>
    </>
  );
}
