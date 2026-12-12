import Link from 'next/link';

export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-800 text-white shadow-sm ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="h-4 w-4"
      >
        <path d="M3 10.5 12 3l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 9.5V21h14V9.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.5 21v-6h5v6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function Brand({
  href = '/',
  label = 'CasaSettle',
  subtitle,
  subtitleClassName = '',
  className = '',
}: {
  href?: string;
  label?: string;
  subtitle?: string;
  subtitleClassName?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2 font-serif text-lg font-semibold text-slate-900 no-underline ${className}`}
    >
      <BrandMark />
      <span className="flex min-w-0 flex-col">
        <span>{label}</span>
        {subtitle ? (
          <span
            className={`truncate font-sans text-xs font-normal text-slate-500 ${subtitleClassName}`}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
