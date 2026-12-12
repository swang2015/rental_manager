import type { SessionUser } from '@/lib/auth/session';
import { homePathForUser } from '@/lib/auth/session';

export type NavItem = {
  href: string;
  label: string;
  disabled?: boolean;
};

/** The shared header navigation for standard accounts. */
export function standardNavForUser(user: SessionUser): NavItem[] {
  return [
    { href: homePathForUser(user), label: 'Home' },
    { href: '/listings', label: 'Browse rentals' },
    {
      href: '/my-applications',
      label: 'My applications',
      disabled: !user.emailVerifiedAt,
    },
    { href: '/appointments', label: 'My appointments' },
  ];
}
