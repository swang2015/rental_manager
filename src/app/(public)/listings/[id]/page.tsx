import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  easternDateKey,
  formatSlotDay,
  getPublishedProperty,
  slotTimeLabel,
} from '@/lib/domain/viewings';
import { formatMoney } from '@/lib/domain/dates';
import { mediaUrl } from '@/lib/labels';
import { Card, PageHeader, TextLink, buttonClass, secondaryButtonClass } from '@/components/ui';

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const property = await getPublishedProperty(id);
  if (!property) notFound();

  const available = property.units.filter((unit) => unit.status === 'AVAILABLE');
  const slotsByDay = new Map<string, typeof property.viewings>();
  for (const slot of property.viewings) {
    const key = formatSlotDay(slot.startsAt);
    const list = slotsByDay.get(key) ?? [];
    list.push(slot);
    slotsByDay.set(key, list);
  }

  return (
    <>
      <PageHeader
        title={property.name}
        subtitle={`${property.addressLine1}, ${property.city}, ${property.region} ${property.postalCode}`}
        actions={
          <Link href="/listings" className={secondaryButtonClass}>
            All rentals
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="About this home">
            {property.description ? (
              <p className="whitespace-pre-line text-sm text-slate-700">{property.description}</p>
            ) : (
              <p className="text-sm text-slate-600">No description provided.</p>
            )}
            {property.photoUrls.length > 0 ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {property.photoUrls.map((url) => (
                  <img
                    key={url}
                    src={mediaUrl(url)}
                    alt={property.name}
                    className="h-40 w-full rounded-md object-cover"
                  />
                ))}
              </div>
            ) : null}
            {property.videoUrl ? (
              <p className="mt-3 text-sm">
                <a href={property.videoUrl} target="_blank" rel="noreferrer" className="underline">
                  Watch the video tour
                </a>
              </p>
            ) : null}
            <p className="mt-3 text-sm text-slate-600">Listed by {property.owner.name}</p>
          </Card>

          <Card title="Rental details">
            {available.length === 0 ? (
              <p className="text-sm text-slate-600">No units are available right now.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {available.slice(0, 1).map((unit) => (
                  <div
                    key={unit.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm text-slate-600">
                        {unit.bedrooms} bd · {unit.bathrooms} ba ·{' '}
                        {formatMoney(unit.rentAmountCents)}
                        /mo
                      </p>
                    </div>
                    <Link href={`/apply/${property.id}?unitId=${unit.id}`} className={buttonClass}>
                      Apply
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card
          title="Book a showing"
          actions={
            <Link href={`/calendar/${property.id}`} className="text-sm underline">
              Full calendar
            </Link>
          }
        >
          {property.viewings.length === 0 ? (
            <p className="text-sm text-slate-600">
              No showing times are available yet. Check back soon.
            </p>
          ) : (
            <div className="space-y-4">
              {Array.from(slotsByDay.entries()).map(([day, slots]) => (
                <div key={day}>
                  <p className="text-sm font-medium text-slate-700">{day}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {slots.map((slot) => {
                      const slotDate = easternDateKey(slot.startsAt);
                      return (
                        <Link
                          key={slot.id}
                          href={`/calendar/${property.id}?month=${slotDate.slice(0, 7)}&date=${slotDate}&slot=${slot.id}`}
                          className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-700 no-underline hover:bg-slate-50"
                        >
                          {slotTimeLabel(slot.startsAt)}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
              <p className="text-xs text-slate-500">
                Times shown in US Eastern. Each appointment is 30 minutes.
              </p>
            </div>
          )}
          <p className="mt-4 text-sm text-slate-600">
            Questions? <TextLink href="/appointments">Manage an existing appointment</TextLink>.
          </p>
        </Card>
      </div>
    </>
  );
}
