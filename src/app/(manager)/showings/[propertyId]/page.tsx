import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireVerifiedOwner } from '@/lib/auth/session';
import {
  easternDateKey,
  easternTimeKey,
  easternToUtc,
  ensureViewingSlots,
  formatSlotDay,
  listShowingBlocks,
  listSlotsInRange,
  slotTimeLabel,
} from '@/lib/domain/viewings';
import { createBlockAction, removeBlockAction } from '../../showings-actions';
import { listUnitEvents } from '@/lib/domain/unit-events';
import { setShowingsPublicAction } from '../../property-actions';
import { searchParam } from '@/lib/actions/helpers';
import {
  Alert,
  Badge,
  Card,
  Field,
  PageHeader,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from '@/components/ui';
import { SubmitButton } from '@/components/submit-button';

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

function nextDateKey(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

function previousMonth(year: number, month: number) {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

function nextMonthOf(year: number, month: number) {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

export default async function OwnerShowingCalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ propertyId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requireVerifiedOwner();
  const { propertyId } = await params;
  const query = await searchParams;
  const property = await context.db.property.findFirst({
    where: { id: propertyId, type: 'RENTAL' },
  });
  if (!property) notFound();

  const { year, month } = parseMonth(searchParam(query, 'month'));
  const monthPrefix = monthKey(year, month);
  const today = easternDateKey(new Date());
  const requestedDate = searchParam(query, 'date');
  const date =
    requestedDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) &&
    requestedDate.startsWith(monthPrefix)
      ? requestedDate
      : today.startsWith(monthPrefix)
        ? today
        : `${monthPrefix}-01`;

  const monthStart = easternToUtc(`${monthPrefix}-01`, '00:00');
  const nextMonthKey =
    month === 12 ? `${year + 1}-01-01` : `${year}-${monthKey(year, month + 1).slice(5)}-01`;
  const monthEnd = easternToUtc(nextMonthKey, '00:00');
  const dayStart = easternToUtc(date, '00:00');
  const dayEnd = easternToUtc(nextDateKey(date), '00:00');

  await ensureViewingSlots(propertyId, monthStart, monthEnd);

  const [monthSlots, monthBlocks, monthEvents, daySlots, dayBlocks, dayEvents] = await Promise.all([
    listSlotsInRange(propertyId, monthStart, monthEnd),
    listShowingBlocks(propertyId, monthStart, monthEnd),
    listUnitEvents(propertyId, monthStart, monthEnd),
    listSlotsInRange(propertyId, dayStart, dayEnd),
    listShowingBlocks(propertyId, dayStart, dayEnd),
    listUnitEvents(propertyId, dayStart, dayEnd),
  ]);

  const openByDay = new Map<string, number>();
  const bookedByDay = new Map<string, number>();
  for (const slot of monthSlots) {
    const key = easternDateKey(slot.startsAt);
    if (slot.status === 'OPEN') {
      openByDay.set(key, (openByDay.get(key) ?? 0) + 1);
    } else if (slot.status === 'BOOKED') {
      bookedByDay.set(key, (bookedByDay.get(key) ?? 0) + 1);
    }
  }
  const blockedDays = new Set(monthBlocks.map((block) => easternDateKey(block.startsAt)));
  const eventDays = new Set(monthEvents.map((event) => easternDateKey(event.startsAt)));

  const slotsByTime = new Map<string, (typeof daySlots)[number]>();
  for (const slot of daySlots) slotsByTime.set(easternTimeKey(slot.startsAt), slot);

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1, 12)).getUTCDay();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const previous = previousMonth(year, month);
  const next = nextMonthOf(year, month);
  const calendarBase = `/showings/${property.id}`;

  return (
    <>
      <PageHeader
        title={`${property.name} showings`}
        subtitle={`${property.addressLine1}, ${property.city} · Click a date, then click times to open or close 30-minute slots.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {property.showingsEnabled ? (
              <Link href={`/calendar/${property.id}`} className={secondaryButtonClass}>
                Public calendar
              </Link>
            ) : null}
            <Link href="/showings" className={secondaryButtonClass}>
              All showings
            </Link>
          </div>
        }
      />
      <Alert error={searchParam(query, 'error')} ok={searchParam(query, 'ok')} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div>
          <p className="text-sm font-semibold text-slate-800">Public listing</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {property.showingsEnabled
              ? 'This property and its calendar are visible to the public.'
              : 'The property stays private until you open its calendar.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge tone={property.showingsEnabled ? 'green' : 'gray'}>
            {property.showingsEnabled ? 'Public' : 'Private'}
          </Badge>
          <form action={setShowingsPublicAction}>
            <input type="hidden" name="propertyId" value={property.id} />
            <input
              type="hidden"
              name="enabled"
              value={property.showingsEnabled ? 'false' : 'true'}
            />
            <input type="hidden" name="returnTo" value={calendarBase} />
            <SubmitButton className={secondaryButtonClass}>
              {property.showingsEnabled ? 'Make private' : 'Open to public'}
            </SubmitButton>
          </form>
        </div>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title={`${MONTH_NAMES[month - 1]} ${year}`}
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
                return <div key={`blank-${index}`} className="min-h-20 rounded bg-slate-50" />;
              }
              const key = `${monthPrefix}-${String(day).padStart(2, '0')}`;
              const open = openByDay.get(key) ?? 0;
              const booked = bookedByDay.get(key) ?? 0;
              const blocked = blockedDays.has(key);
              const hasEvent = eventDays.has(key);
              return (
                <Link
                  key={key}
                  href={`${calendarBase}?month=${monthPrefix}&date=${key}`}
                  className={`min-h-20 rounded border p-1 text-left no-underline ${
                    key === date
                      ? 'border-slate-900 bg-slate-100'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-medium text-slate-700">{day}</p>
                  {open > 0 ? <p className="mt-1 text-[11px] text-sky-700">{open} open</p> : null}
                  {booked > 0 ? (
                    <p className="mt-0.5 text-[11px] text-emerald-700">{booked} booked</p>
                  ) : null}
                  {blocked ? <p className="mt-0.5 text-[11px] text-rose-700">Blocked</p> : null}
                  {hasEvent ? <p className="mt-0.5 text-[11px] text-violet-700">Event</p> : null}
                </Link>
              );
            })}
          </div>
        </Card>

        <Card title="Availability">
          <p className="font-serif text-lg font-semibold text-slate-900">
            {formatSlotDay(easternToUtc(date, '12:00'))}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            7:30 AM–7:30 PM Eastern. Booked and blocked times are shown here.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {TIME_CELLS.map((time) => {
              const slot = slotsByTime.get(time);
              const cellStart = easternToUtc(date, time);
              const cellEnd = new Date(cellStart.getTime() + SLOT_MS);
              const block = dayBlocks.find(
                (item) => cellStart < item.endsAt && cellEnd > item.startsAt,
              );
              const event = dayEvents.find(
                (item) => cellStart < item.endsAt && cellEnd > item.startsAt,
              );

              if (slot?.status === 'BOOKED') {
                const appointment = slot.appointments[0];
                return (
                  <div
                    key={time}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-900"
                    title={appointment ? `${appointment.name} · ${appointment.email}` : 'Booked'}
                  >
                    <span className="block font-medium">{slotTimeLabel(slot.startsAt)}</span>
                    <span className="mt-0.5 block truncate text-[11px]">
                      {appointment?.name ?? 'Booked'}
                    </span>
                  </div>
                );
              }

              if (slot) {
                return (
                  <div
                    key={time}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm text-slate-800"
                  >
                    <span className="block font-medium">{slotTimeLabel(slot.startsAt)}</span>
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
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Block unavailable time">
          <p className="mb-4 text-sm text-slate-600">
            Availability is generated daily from 7:30 AM to 7:30 PM Eastern. Block ranges you cannot
            host showings.
          </p>
          <form action={createBlockAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="propertyId" value={property.id} />
            <input type="hidden" name="date" value={date} />
            <Field label="From">
              <input
                name="startTime"
                type="time"
                step={1800}
                defaultValue="09:00"
                required
                className={inputClass}
              />
            </Field>
            <Field label="To">
              <input
                name="endTime"
                type="time"
                step={1800}
                defaultValue="17:00"
                required
                className={inputClass}
              />
            </Field>
            <Field label="Repeat">
              <select name="recurrence" defaultValue="NONE" className={inputClass}>
                <option value="NONE">Does not repeat</option>
                <option value="WEEKLY">Weekly</option>
              </select>
            </Field>
            <Field label="Repeat until" hint="Optional for weekly blocks; defaults to 8 weeks.">
              <input name="repeatUntil" type="date" className={inputClass} />
            </Field>
            <Field label="Reason (optional)" className="sm:col-span-2">
              <input
                name="note"
                placeholder="Repairs, travel, already rented…"
                className={inputClass}
              />
            </Field>
            <div className="sm:col-span-2">
              <SubmitButton className={buttonClass} pendingLabel="Blocking…">
                Block this time
              </SubmitButton>
            </div>
            <p className="text-xs text-slate-500 sm:col-span-2">
              Weekly blocks repeat through the repeat-until date. Open slots inside the range are
              removed; booked showings must be cancelled first.
            </p>
          </form>

          {dayBlocks.length > 0 ? (
            <div className="mt-4 border-t border-slate-200 pt-3">
              <p className="text-sm font-medium text-slate-700">Blocked on this day</p>
              <ul className="mt-2 space-y-2 text-sm text-slate-700">
                {dayBlocks.map((block) => (
                  <li key={block.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {slotTimeLabel(block.startsAt)} – {slotTimeLabel(block.endsAt)}
                      {block.recurrence === 'WEEKLY' ? ' · Weekly' : ''}
                      {block.note ? ` · ${block.note}` : ''}
                    </span>
                    <span className="flex flex-wrap items-center gap-3">
                      {block.seriesId ? (
                        <form action={removeBlockAction}>
                          <input type="hidden" name="propertyId" value={property.id} />
                          <input type="hidden" name="blockId" value={block.id} />
                          <input type="hidden" name="date" value={date} />
                          <input type="hidden" name="series" value="true" />
                          <SubmitButton className="text-xs text-rose-700 underline">
                            Remove series
                          </SubmitButton>
                        </form>
                      ) : null}
                      <form action={removeBlockAction}>
                        <input type="hidden" name="propertyId" value={property.id} />
                        <input type="hidden" name="blockId" value={block.id} />
                        <input type="hidden" name="date" value={date} />
                        <SubmitButton className="text-xs text-slate-600 underline">
                          Remove block
                        </SubmitButton>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>

        <Card title="Booked on this day">
          {daySlots.filter((slot) => slot.status === 'BOOKED').length === 0 ? (
            <p className="text-sm text-slate-600">No showings are booked on this day.</p>
          ) : (
            <ul className="space-y-2 text-sm text-slate-700">
              {daySlots
                .filter((slot) => slot.status === 'BOOKED')
                .map((slot) => (
                  <li key={slot.id}>
                    <span className="font-medium">{slotTimeLabel(slot.startsAt)}</span> ·{' '}
                    {slot.appointments[0]?.name ?? 'Booked'}
                    {slot.appointments[0] ? ` · ${slot.appointments[0].email}` : ''}
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
