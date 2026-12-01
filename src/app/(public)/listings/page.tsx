import Link from 'next/link';
import { listPublishedProperties, formatSlotLabel } from '@/lib/domain/viewings';
import { formatMoney } from '@/lib/domain/dates';
import { Card, PageHeader, TextLink, secondaryButtonClass } from '@/components/ui';

export default async function ListingsPage() {
  const properties = await listPublishedProperties();

  return (
    <>
      <PageHeader
        title="Available rentals"
        subtitle="Browse homes, book a 30-minute viewing, and apply online."
      />

      <div className="grid gap-4">
        {properties.length === 0 ? (
          <Card title="No listings yet">
            <p className="text-sm text-slate-600">
              Owners have not published any properties yet. Check back soon.
            </p>
          </Card>
        ) : (
          properties.map((property) => {
            const available = property.units.filter((unit) => unit.status === 'AVAILABLE');
            const rents = available.map((unit) => unit.rentAmountCents);
            const cheapest = rents.length > 0 ? Math.min(...rents) : null;

            return (
              <Card key={property.id} title={property.name}>
                <p className="text-sm text-slate-600">
                  {property.addressLine1}, {property.city}, {property.region} {property.postalCode}
                </p>
                <p className="mt-2 text-sm text-slate-700">
                  {available.length} available unit{available.length === 1 ? '' : 's'}
                  {cheapest !== null ? ` · from ${formatMoney(cheapest)}/mo` : ''}
                </p>
                {property.description ? (
                  <p className="mt-2 line-clamp-3 text-sm text-slate-600">{property.description}</p>
                ) : null}
                <p className="mt-2 text-sm text-slate-600">
                  Next viewing:{' '}
                  {property.viewings[0] ? formatSlotLabel(property.viewings[0].startsAt) : 'none scheduled'}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link href={`/listings/${property.id}`} className={secondaryButtonClass}>
                    View details
                  </Link>
                  {property.viewings[0] ? (
                    <Link href={`/book/${property.viewings[0].id}`} className={secondaryButtonClass}>
                      Book a viewing
                    </Link>
                  ) : null}
                </div>
              </Card>
            );
          })
        )}
      </div>

      <p className="mt-6 text-sm text-slate-500">
        Are you an owner? <TextLink href="/sign-in">Sign in</TextLink> to manage listings.
      </p>
    </>
  );
}
