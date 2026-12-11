import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser, homePathForUser } from '@/lib/auth/session';
import { Brand } from '@/components/brand';
import { UserAvatar } from '@/components/user-avatar';

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect('/sign-in?returnTo=%2Faccount');
  const home = homePathForUser(user);

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Brand href={home} />
          <div className="flex items-center gap-4">
            <Link href={home} className="text-sm text-slate-600 underline hover:text-slate-900">
              Back to workspace
            </Link>
            <UserAvatar name={user.name} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
    </div>
  );
}
