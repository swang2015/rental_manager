import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  easternDateKey,
  easternToUtc,
  ensureViewingSlots,
  formatSlotDay,
  getPublishedProperty,
  listCalendarSlots,
  slotTimeLabel,
} from '@/lib/domain/viewings';
import { getSessionUser } from '@/lib/auth/session';
import { bookCalendarAction } from '../actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Card,
  Field,
  PageHeader,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';
import { PasswordInput } from '@/components/password-input';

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
  const monthPrefix = monthKey(year, month);
  const monthStart = easternToUtc(`${monthPrefix}-01`, '00:00');
  const nextMonthKey =
    month === 12 ? `${year + 1}-01-01` : `${year}-${monthKey(year, month + 1).slice(5)}-01`;
  const monthEnd = easternToUtc(nextMonthKey, '00:00');

  await ensureViewingSlots(propertyId, monthStart, monthEnd);
  const slots = await listCalendarSlots(propertyId, year, month);

  const byDay = new Map<string, typeof slots>();
  for (const slot of slots) {
    const key = easternDateKey(slot.startsAt);
    const list = byDay.get(key) ?? [];
    list.push(slot);
    byDay.set(key, list);
  }

  const requestedDate = searchParam(query, 'date');
  const firstAvailableDate = slots[0] ? easternDateKey(slots[0].startsAt) : null;
  const today = easternDateKey(new Date());
  const selectedDate =
    requestedDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) &&
    requestedDate.startsWith(monthPrefix)
      ? requestedDate
      : (firstAvailableDate ?? (today.startsWith(monthPrefix) ? today : `${monthPrefix}-01`));

  const selectedSlots = byDay.get(selectedDate) ?? [];
  const selectedSlotId = searchParam(query, 'slot');
  const selectedSlot = selectedSlots.find((slot) => slot.id === selectedSlotId) ?? null;
  const nextAvailable = slots.find((slot) => easternDateKey(slot.startsAt) > selectedDate);
  const user = await getSessionUser();

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1, 12)).getUTCDay();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const previous = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  const calendarBase = `/calendar/${propertyId}`;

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

      <Alert error={searchParam(query, 'error')} ok={searchParam(query, 'ok')} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title="Select a date"
          actions={
            <div className="flex gap-2">
              <Link
                href={`${calendarBase}?month=${monthKey(previous.year, previous.month)}`}
                className={secondaryButtonClass}
              >
                Previous
              </Link>
              <Link
                href={`${calendarBase}?month=${monthKey(next.year, next.month)}`}
                className={secondaryButtonClass}
              >
                Next
              </Link>
            </div>
          }
        >
          <p className="mb-3 font-serif text-lg font-semibold text-slate-900">
            {MONTH_NAMES[month - 1]} {year}
          </p>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (day === null) {
                return <div key={`blank-${index}`} className="min-h-14 rounded bg-slate-50" />;
              }
              const key = `${monthPrefix}-${String(day).padStart(2, '0')}`;
              const available = (byDay.get(key) ?? []).length;
              const selected = key === selectedDate;
              return (
                <Link
                  key={key}
                  href={`${calendarBase}?month=${monthPrefix}&date=${key}`}
                  aria-label={`${key}${available > 0 ? `, ${available} time${available === 1 ? '' : 's'} available` : ', no times'}`}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-lg border text-sm no-underline transition ${
                    selected
                      ? 'border-sky-800 bg-sky-800 font-medium text-white'
                      : available > 0
                        ? 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50'
                        : 'border-slate-100 bg-slate-50 text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  <span>{day}</span>
                  {available > 0 ? (
                    <span
                      className={`mt-1 h-1.5 w-1.5 rounded-full ${
                        selected ? 'bg-white' : 'bg-emerald-500'
                      }`}
                    />
                  ) : null}
                </Link>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Green dots mark days with available showing times. Times are US Eastern.
          </p>
        </Card>

        <Card title="Select a time">
          <p className="font-serif text-lg font-semibold text-slate-900">
            {selectedSlot
              ? slotTimeLabel(selectedSlot.startsAt)
              : formatSlotDay(easternToUtc(selectedDate, '12:00'))}
          </p>

          {selectedSlot ? (
            <form action={bookCalendarAction} className="mt-4 grid gap-3">
              <input type="hidden" name="propertyId" value={property.id} />
              <input type="hidden" name="slotId" value={selectedSlot.id} />
              <input type="hidden" name="month" value={monthPrefix} />
              <input type="hidden" name="date" value={selectedDate} />
              <Field label="Your name">
                <input
                  name="name"
                  required
                  defaultValue={user?.name ?? ''}
                  className={inputClass}
                />
              </Field>
              <Field label="Email">
                <input
                  name="email"
                  type="email"
                  required
                  defaultValue={user?.email ?? ''}
                  className={inputClass}
                />
              </Field>
              <Field label="Phone (optional)">
                <input name="phone" defaultValue={user?.phone ?? ''} className={inputClass} />
              </Field>
              {!user || !user.emailVerifiedAt ? (
                <PasswordInput
                  label="Password (for new accounts)"
                  hint="At least 8 characters. You can sign in to see this appointment."
                  name="password"
                  autoComplete="new-password"
                />
              ) : null}
              <Field label="Notes (optional)">
                <input name="notes" className={inputClass} />
              </Field>
              <SubmitButton className={`${buttonClass} w-full`} pendingLabel="Booking…">
                Confirm 30-minute showing
              </SubmitButton>
              <Link
                href={`${calendarBase}?month=${monthPrefix}&date=${selectedDate}`}
                className="text-center text-sm text-slate-600 underline"
              >
                Choose another time
              </Link>
            </form>
          ) : selectedSlots.length === 0 ? (
            <div className="mt-4">
              <p className="text-sm text-slate-600">
                No showing times are available on this day. Choose another date.
              </p>
              {nextAvailable ? (
                <Link
                  href={`${calendarBase}?month=${monthKey(year, month)}&date=${easternDateKey(nextAvailable.startsAt)}`}
                  className={`${secondaryButtonClass} mt-4`}
                >
                  Next available day
                </Link>
              ) : null}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {selectedSlots.map((slot) => (
                <Link
                  key={slot.id}
                  href={`${calendarBase}?month=${monthPrefix}&date=${selectedDate}&slot=${slot.id}`}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm font-medium text-slate-800 no-underline transition hover:border-sky-600 hover:bg-sky-50 hover:text-sky-900"
                >
                  {slotTimeLabel(slot.startsAt)}
                  <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                    30 min
                  </span>
                </Link>
              ))}
            </div>
          )}

          <p className="mt-4 text-xs text-slate-500">
            {selectedSlot
              ? 'We will email a confirmation and a link to change or cancel the appointment.'
              : 'Pick a time to book directly on this calendar. No account is needed.'}
          </p>
        </Card>
      </div>
    </>
  );
}
