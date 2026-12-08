import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  easternDateKey,
  getPublishedProperty,
  listCalendarSlots,
  slotTimeLabel,
} from '@/lib/domain/viewings';
import { searchParam } from '@/lib/actions/helpers';
import { Card, PageHeader, secondaryButtonClass } from '@/components/ui';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseMonth(value: string | undefined) {
  if (value && /^\d{4}-\d{2}$/.test(value)) {
    const [year, month] = value.split('-').map(Number);
    if (month >= 1 && month <= 12) return { year, month };
  }
  const now = new Date();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export default async function PropertyShowingCalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ propertyId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { propertyId } = await params;
  const query = await searchParams;
  const property = await getPublishedProperty(propertyId);
  if (!property) notFound();

  const { year, month } = parseMonth(searchParam(query, 'month'));
  const slots = await listCalendarSlots(propertyId, year, month);

  const byDay = new Map<string, typeof slots>();
  for (const slot of slots) {
    const key = easternDateKey(slot.startsAt);
    const list = byDay.get(key) ?? [];
    list.push(slot);
    byDay.set(key, list);
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1, 12)).getUTCDay();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const previous = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };

  return (
    <>
      <PageHeader
        title="Showing calendar"
        subtitle={`${property.name} · ${property.addressLine1}, ${property.city}`}
        actions={
          <Link href={`/listings/${property.id}`} className={secondaryButtonClass}>
            Back to listing
          </Link>
        }
      />

      <Card
        title={`${MONTH_NAMES[month - 1]} ${year}`}
        actions={
          <div className="flex gap-2">
            <Link
              href={`/calendar/${propertyId}?month=${monthKey(previous.year, previous.month)}`}
              className={secondaryButtonClass}
            >
              Previous
            </Link>
            <Link
              href={`/calendar/${propertyId}?month=${monthKey(next.year, next.month)}`}
              className={secondaryButtonClass}
            >
              Next
            </Link>
          </div>
        }
      >
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-1">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, index) => {
            if (day === null)
              return <div key={`blank-${index}`} className="min-h-24 rounded bg-slate-50" />;
            const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const daySlots = byDay.get(key) ?? [];
            return (
              <div key={key} className="min-h-24 rounded border border-slate-200 p-1 text-left">
                <p className="text-xs font-medium text-slate-600">{day}</p>
                <div className="mt-1 space-y-1">
                  {daySlots.map((slot) => (
                    <Link
                      key={slot.id}
                      href={`/book/${slot.id}`}
                      className="block rounded bg-sky-50 px-1 py-0.5 text-[11px] text-sky-900 no-underline hover:bg-sky-100"
                    >
                      {slotTimeLabel(slot.startsAt)}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Times are US Eastern. Each showing is 30 minutes.
        </p>
      </Card>
    </>
  );
}
