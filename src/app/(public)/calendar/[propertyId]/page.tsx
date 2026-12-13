import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublishedProperty } from '@/lib/domain/viewings';
import { searchParam } from '@/lib/actions/helpers';
import { PageHeader, secondaryButtonClass } from '@/components/ui';
import { ShowingCalendar } from '@/components/showing-calendar';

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
      <ShowingCalendar
        propertyId={property.id}
        month={searchParam(query, 'month')}
        date={searchParam(query, 'date')}
        slot={searchParam(query, 'slot')}
        basePath={`/calendar/${property.id}`}
        error={searchParam(query, 'error')}
        ok={searchParam(query, 'ok')}
      />
    </>
  );
}
