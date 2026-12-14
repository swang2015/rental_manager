import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublishedProperty } from '@/lib/domain/viewings';
import { formatMoney } from '@/lib/domain/dates';
import { mediaUrl } from '@/lib/labels';
import { searchParam } from '@/lib/actions/helpers';
import { Card, PageHeader, buttonClass, secondaryButtonClass } from '@/components/ui';
import { ShowingCalendar } from '@/components/showing-calendar';

export default async function ListingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const property = await getPublishedProperty(id);
  if (!property) notFound();

  const available = property.units.filter((unit) => unit.status === 'AVAILABLE');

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

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card title="Address" className="bg-slate-50">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm text-slate-700">
                <p className="font-medium">{property.addressLine1}</p>
                <p>
                  {property.city}, {property.region} {property.postalCode}
                </p>
              </div>
              {available[0] ? (
                <Link
                  href={`/apply/${property.id}?unitId=${available[0].id}`}
                  className={buttonClass}
                >
                  Apply
                </Link>
              ) : null}
            </div>
          </Card>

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
                  <div key={unit.id} className="py-3">
                    <p className="text-sm text-slate-600">
                      {unit.bedrooms} bd · {unit.bathrooms} ba · {formatMoney(unit.rentAmountCents)}
                      /mo
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <h2 className="font-serif text-2xl font-semibold text-slate-900">Book a showing</h2>
          <ShowingCalendar
            propertyId={property.id}
            month={searchParam(query, 'month')}
            date={searchParam(query, 'date')}
            slot={searchParam(query, 'slot')}
            basePath={`/listings/${property.id}`}
            error={searchParam(query, 'error')}
            ok={searchParam(query, 'ok')}
            layout="stacked"
          />
          <p className="text-sm text-slate-600">
            Questions?{' '}
            <Link href="/appointments" className="font-medium text-sky-800 underline">
              Manage an existing appointment
            </Link>
            .
          </p>
        </div>
      </div>
    </>
  );
}
