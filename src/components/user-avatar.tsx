import Link from 'next/link';

function initialsFor(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return initials || '?';
}

export function UserAvatar({
  name,
  href = '/account',
  className = '',
}: {
  name: string;
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="Edit your account"
      title={`${name} · Edit your account`}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-xs font-semibold text-sky-800 ring-1 ring-sky-100 transition hover:bg-sky-100 ${className}`}
    >
      {initialsFor(name)}
    </Link>
  );
}
