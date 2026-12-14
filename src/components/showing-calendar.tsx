import Link from 'next/link';
import {
  easternDateKey,
  easternTimeKey,
  easternToUtc,
  ensureViewingSlots,
  formatSlotDay,
  listCalendarSlots,
  listShowingBlocks,
  listSlotsInRange,
  slotTimeLabel,
} from '@/lib/domain/viewings';
import { listUnitEvents } from '@/lib/domain/unit-events';
import { getSessionUser } from '@/lib/auth/session';
import { bookCalendarAction } from '@/app/(public)/calendar/actions';
import { Alert, Card, Field, buttonClass, inputClass, secondaryButtonClass } from '@/components/ui';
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
const DAY_START_MINUTES = 7 * 60 + 30;
const DAY_END_MINUTES = 19 * 60 + 30;
const SLOT_MS = 30 * 60_000;
type CalendarSlot = {
  id: string;
  startsAt: Date;
  status: 'OPEN' | 'BOOKED' | 'CANCELLED';
  appointments?: { id: string; name: string; email: string }[];
};
const TIME_CELLS = Array.from(
  { length: (DAY_END_MINUTES - DAY_START_MINUTES) / 30 },
  (_, index) => {
    const minutes = DAY_START_MINUTES + index * 30;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  },
);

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

export async function ShowingCalendar({
  propertyId,
  month,
  date,
  slot,
  basePath,
  error,
  ok,
  layout = 'split',
  mode = 'public',
}: {
  propertyId: string;
  month?: string;
  date?: string;
  slot?: string;
  basePath: string;
  error?: string;
  ok?: string;
  layout?: 'split' | 'stacked';
  mode?: 'public' | 'owner';
}) {
  const ownerMode = mode === 'owner';
  const { year, month: monthNumber } = parseMonth(month);
  const monthPrefix = monthKey(year, monthNumber);
  const monthStart = easternToUtc(`${monthPrefix}-01`, '00:00');
  const nextMonthKey =
    monthNumber === 12
      ? `${year + 1}-01-01`
      : `${year}-${monthKey(year, monthNumber + 1).slice(5)}-01`;
  const monthEnd = easternToUtc(nextMonthKey, '00:00');

  await ensureViewingSlots(propertyId, monthStart, monthEnd);
  const now = new Date();
  const publicSlots = ownerMode ? [] : await listCalendarSlots(propertyId, year, monthNumber);
  const ownerSlots = ownerMode
    ? (await listSlotsInRange(propertyId, monthStart, monthEnd)).filter(
        (item) => item.endsAt.getTime() > now.getTime(),
      )
    : [];
  const slots = (ownerMode ? ownerSlots : publicSlots) as CalendarSlot[];
  const blocks = ownerMode
    ? (await listShowingBlocks(propertyId, monthStart, monthEnd)).filter(
        (block) => block.endsAt.getTime() > now.getTime(),
      )
    : [];
  const events = ownerMode
    ? (await listUnitEvents(propertyId, monthStart, monthEnd)).filter(
        (event) => event.endsAt.getTime() > now.getTime(),
      )
    : [];

  const byDay = new Map<string, typeof slots>();
  for (const item of slots) {
    const key = easternDateKey(item.startsAt);
    const list = byDay.get(key) ?? [];
    list.push(item);
    byDay.set(key, list);
  }

  const firstAvailableDate = slots[0] ? easternDateKey(slots[0].startsAt) : null;
  const today = easternDateKey(new Date());
  const selectedDate =
    date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date.startsWith(monthPrefix)
      ? date
      : (firstAvailableDate ?? (today.startsWith(monthPrefix) ? today : `${monthPrefix}-01`));

  const selectedSlots = byDay.get(selectedDate) ?? [];
  const selectedSlot = selectedSlots.find((item) => item.id === slot) ?? null;
  const nextAvailable = slots.find((item) => easternDateKey(item.startsAt) > selectedDate);
  const user = await getSessionUser();

  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1, 12)).getUTCDay();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const previous =
    monthNumber === 1 ? { year: year - 1, month: 12 } : { year, month: monthNumber - 1 };
  const next = monthNumber === 12 ? { year: year + 1, month: 1 } : { year, month: monthNumber + 1 };

  const openByDay = new Map<string, number>();
  const bookedByDay = new Map<string, number>();
  for (const item of slots) {
    const key = easternDateKey(item.startsAt);
    if (item.status === 'OPEN') {
      openByDay.set(key, (openByDay.get(key) ?? 0) + 1);
    } else if (item.status === 'BOOKED') {
      bookedByDay.set(key, (bookedByDay.get(key) ?? 0) + 1);
    }
  }
  const blockedDays = new Set(blocks.map((block) => easternDateKey(block.startsAt)));
  const eventDays = new Set(events.map((event) => easternDateKey(event.startsAt)));

  const slotsByTime = new Map<string, (typeof selectedSlots)[number]>();
  for (const item of selectedSlots) slotsByTime.set(easternTimeKey(item.startsAt), item);
  const dayBlocks = blocks.filter(
    (block) =>
      easternDateKey(block.startsAt) === selectedDate ||
      easternDateKey(block.endsAt) === selectedDate,
  );
  const dayEvents = events.filter(
    (event) =>
      easternDateKey(event.startsAt) === selectedDate ||
      easternDateKey(event.endsAt) === selectedDate,
  );

  return (
    <>
      <Alert error={error} ok={ok} />
      <div
        className={
          layout === 'stacked' ? 'space-y-6' : 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]'
        }
      >
        <Card
          title="Select a date"
          actions={
            <div className="flex gap-2">
              <Link
                href={`${basePath}?month=${monthKey(previous.year, previous.month)}`}
                className={secondaryButtonClass}
              >
                Previous
              </Link>
              <Link
                href={`${basePath}?month=${monthKey(next.year, next.month)}`}
                className={secondaryButtonClass}
              >
                Next
              </Link>
            </div>
          }
        >
          <p className="mb-3 font-serif text-lg font-semibold text-slate-900">
            {MONTH_NAMES[monthNumber - 1]} {year}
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
              const open = openByDay.get(key) ?? 0;
              const booked = bookedByDay.get(key) ?? 0;
              const available = open + booked;
              const blocked = blockedDays.has(key);
              const hasEvent = eventDays.has(key);
              const selected = key === selectedDate;
              return (
                <Link
                  key={key}
                  href={`${basePath}?month=${monthPrefix}&date=${key}`}
                  aria-label={`${key}${available > 0 ? `, ${available} time${available === 1 ? '' : 's'}` : ', no times'}`}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-lg border text-sm no-underline transition ${
                    selected
                      ? 'border-sky-800 bg-sky-800 font-medium text-white'
                      : available > 0 || blocked || hasEvent
                        ? 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50'
                        : 'border-slate-100 bg-slate-50 text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  <span>{day}</span>
                  {ownerMode ? (
                    <span className="mt-1 flex items-center justify-center gap-0.5">
                      {open > 0 ? (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : 'bg-sky-500'}`}
                        />
                      ) : null}
                      {booked > 0 ? (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : 'bg-emerald-500'}`}
                        />
                      ) : null}
                      {blocked ? (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : 'bg-rose-500'}`}
                        />
                      ) : null}
                      {hasEvent ? (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : 'bg-violet-500'}`}
                        />
                      ) : null}
                    </span>
                  ) : available > 0 ? (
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
            {ownerMode
              ? 'Open, booked, blocked, and unit-event times are reflected here.'
              : 'Green dots mark days with available showing times.'}{' '}
            Times are US Eastern.
          </p>
        </Card>

        <Card title={ownerMode ? 'Availability' : 'Select a time'}>
          <p className="font-serif text-lg font-semibold text-slate-900">
            {ownerMode
              ? formatSlotDay(easternToUtc(selectedDate, '12:00'))
              : selectedSlot
                ? slotTimeLabel(selectedSlot.startsAt)
                : formatSlotDay(easternToUtc(selectedDate, '12:00'))}
          </p>

          {ownerMode ? (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {TIME_CELLS.map((time) => {
                const item = slotsByTime.get(time);
                const cellStart = easternToUtc(selectedDate, time);
                const cellEnd = new Date(cellStart.getTime() + SLOT_MS);
                const block = dayBlocks.find(
                  (entry) => cellStart < entry.endsAt && cellEnd > entry.startsAt,
                );
                const event = dayEvents.find(
                  (entry) => cellStart < entry.endsAt && cellEnd > entry.startsAt,
                );

                if (item?.status === 'BOOKED') {
                  const appointment = item.appointments?.[0];
                  return (
                    <div
                      key={time}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-900"
                      title={appointment ? `${appointment.name} · ${appointment.email}` : 'Booked'}
                    >
                      <span className="block font-medium">{slotTimeLabel(item.startsAt)}</span>
                      <span className="mt-0.5 block truncate text-[11px]">
                        {appointment?.name ?? 'Booked'}
                      </span>
                    </div>
                  );
                }

                if (item) {
                  return (
                    <div
                      key={time}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm text-slate-800"
                    >
                      <span className="block font-medium">{slotTimeLabel(item.startsAt)}</span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">Open</span>
                    </div>
                  );
                }

                if (block) {
                  return (
                    <div
                      key={time}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-center text-sm text-rose-900"
                      title={block.note ?? 'Blocked'}
                    >
                      <span className="block font-medium">{time}</span>
                      <span className="mt-0.5 block text-[11px]">Blocked</span>
                    </div>
                  );
                }

                if (event) {
                  return (
                    <div
                      key={time}
                      className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-center text-sm text-violet-900"
                      title={event.note ?? event.title}
                    >
                      <span className="block font-medium">{time}</span>
                      <span className="mt-0.5 block truncate text-[11px]">{event.title}</span>
                    </div>
                  );
                }

                return (
                  <div
                    key={time}
                    className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-center text-sm text-slate-400"
                  >
                    <span className="block font-medium">{time}</span>
                    <span className="mt-0.5 block text-[11px]">—</span>
                  </div>
                );
              })}
            </div>
          ) : selectedSlot ? (
            <form action={bookCalendarAction} className="mt-4 grid gap-3">
              <input type="hidden" name="propertyId" value={propertyId} />
              <input type="hidden" name="slotId" value={selectedSlot.id} />
              <input type="hidden" name="month" value={monthPrefix} />
              <input type="hidden" name="date" value={selectedDate} />
              <input type="hidden" name="returnTo" value={basePath} />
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
                href={`${basePath}?month=${monthPrefix}&date=${selectedDate}`}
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
                  href={`${basePath}?month=${monthPrefix}&date=${easternDateKey(nextAvailable.startsAt)}`}
                  className={`${secondaryButtonClass} mt-4`}
                >
                  Next available day
                </Link>
              ) : null}
            </div>
          ) : (
            <form method="get" action={basePath} className="mt-4 grid gap-3">
              <input type="hidden" name="month" value={monthPrefix} />
              <input type="hidden" name="date" value={selectedDate} />
              <Field label="Time">
                <select name="slot" required defaultValue="" className={inputClass}>
                  <option value="" disabled>
                    Choose a time
                  </option>
                  {selectedSlots.map((item) => (
                    <option key={item.id} value={item.id}>
                      {slotTimeLabel(item.startsAt)} · 30 min
                    </option>
                  ))}
                </select>
              </Field>
              <SubmitButton className={buttonClass}>Continue</SubmitButton>
            </form>
          )}

          {!ownerMode ? (
            <p className="mt-4 text-xs text-slate-500">
              {selectedSlot
                ? 'We will email a confirmation and a link to change or cancel the appointment.'
                : 'Pick a time to book directly on this calendar. No account is needed.'}
            </p>
          ) : null}
        </Card>
      </div>
    </>
  );
}
