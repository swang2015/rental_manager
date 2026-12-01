import Link from 'next/link';
import { resendVerificationAction } from '../verification-actions';
import { Alert, Field, buttonClass, inputClass } from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';
import { searchParam } from '@/lib/actions/helpers';

const MESSAGES: Record<string, string> = {
  expired: 'This verification link has expired. Request a new one below.',
  used: 'This link was already used. If your account is active, sign in instead.',
  invalid: 'This verification link is not valid. Request a new one below.',
};

export default async function VerifyEmailFallbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const status = searchParam(params, 'status') ?? 'invalid';
  const email = searchParam(params, 'email') ?? '';

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Verification link problem</h1>
      <p className="mb-4 text-sm text-slate-600">{MESSAGES[status] ?? MESSAGES.invalid}</p>
      <Alert error={searchParam(params, 'error')} ok={searchParam(params, 'ok')} />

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
        <Link href="/sign-in" className="font-medium text-slate-900">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
