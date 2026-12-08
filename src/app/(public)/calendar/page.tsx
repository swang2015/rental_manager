import Link from 'next/link';
import { formatSlotLabel, listPublishedProperties } from '@/lib/domain/viewings';
import { Card, PageHeader, secondaryButtonClass } from '@/components/ui';

export default async function ShowingCalendarsPage() {
  const properties = await listPublishedProperties();

  return (
    <>
      <PageHeader
        title="Showing calendars"
        subtitle="Each rental has its own 30-minute showing calendar. Open a property to pick a time."
      />

      <div className="grid gap-4">
        {properties.length === 0 ? (
          <Card title="No public showing calendars">
            <p className="text-sm text-slate-600">
              No owner has opened a showing calendar to the public yet. Check back soon.
            </p>
          </Card>
        ) : (
          properties.map((property) => (
            <Card key={property.id} title={property.name}>
              <p className="text-sm text-slate-600">
                {property.addressLine1}, {property.city}, {property.region} {property.postalCode}
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Next showing:{' '}
                {property.viewings[0]
                  ? formatSlotLabel(property.viewings[0].startsAt)
                  : 'none scheduled'}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href={`/calendar/${property.id}`} className={secondaryButtonClass}>
                  Open showing calendar
                </Link>
                <Link href={`/listings/${property.id}`} className={secondaryButtonClass}>
                  View listing
                </Link>
              </div>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
