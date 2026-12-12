import Link from 'next/link';
import { searchParam } from '@/lib/actions/helpers';

const MESSAGES: Record<string, string> = {
  invalid: 'This email-change link is not valid.',
  expired: 'This email-change link has expired. Request a new change from your account page.',
  used: 'This email-change link was already used.',
  taken: 'That email address is already used by another account. Choose a different one.',
};

export default async function VerifyEmailChangePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const status = searchParam(params, 'status') ?? 'invalid';
  const email = searchParam(params, 'email');
  const success = status === 'success';

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">
        {success ? 'Email updated' : 'Email change problem'}
      </h1>
      <p className="mb-4 text-sm text-slate-600">
        {success
          ? `Your account email is now ${email ?? 'the new address'}. Sign in again with the new address.`
          : (MESSAGES[status] ?? MESSAGES.invalid)}
      </p>
      <p className="text-sm">
        <Link href="/sign-in" className="font-medium text-sky-800 underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
