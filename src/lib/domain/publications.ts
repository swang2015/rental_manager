import { prisma } from '@/lib/db';
import { assertCondition, assertFound } from '@/lib/domain/errors';

export const PUBLISH_PLATFORMS = [
  { value: 'RENTEASE', label: 'RentEase listings' },
  { value: 'ZILLOW', label: 'Zillow' },
  { value: 'APARTMENTS', label: 'Apartments.com' },
  { value: 'FACEBOOK', label: 'Facebook Marketplace' },
] as const;

export type PublishPlatform = (typeof PUBLISH_PLATFORMS)[number]['value'];

export async function publishListing(
  ownerUserId: string,
  propertyId: string,
  platforms: string[],
) {
  const property = assertFound(
    await prisma.property.findFirst({ where: { id: propertyId, ownerUserId } }),
    'Property not found.',
  );
  assertCondition(
    property.verification === 'VERIFIED',
    'Verify this property before publishing it.',
    'invalid_state',
  );
  assertCondition(platforms.length > 0, 'Choose at least one platform.');

  const listingUrl = `/listings/${property.id}`;
  const webhook = process.env.PUBLISH_WEBHOOK_URL;
  const token = process.env.PUBLISH_WEBHOOK_TOKEN;

  for (const platform of platforms) {
    let url: string | null = null;
    let status = 'PENDING';

    if (platform === 'RENTEASE') {
      url = listingUrl;
      status = 'PUBLISHED';
    } else if (webhook) {
      try {
        const response = await fetch(webhook, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            platform,
            listing: {
              id: property.id,
              name: property.name,
              addressLine1: property.addressLine1,
              city: property.city,
              region: property.region,
              postalCode: property.postalCode,
              bedrooms: property.bedrooms,
              bathrooms: property.bathrooms,
              rentAmountCents: property.rentAmountCents,
              petsAllowed: property.petsAllowed,
              description: property.description,
              photoUrls: property.photoUrls,
              videoUrl: property.videoUrl,
              publishedUrl: listingUrl,
            },
          }),
        });
        if (response.ok) {
          const payload = (await response.json().catch(() => ({}))) as { url?: string };
          url = payload.url ?? null;
          status = 'PUBLISHED';
        }
      } catch {
        status = 'PENDING';
      }
    }

    await prisma.listingPublication.upsert({
      where: { propertyId_platform: { propertyId: property.id, platform } },
      create: {
        ownerUserId,
        propertyId: property.id,
        platform,
        url,
        status,
      },
      update: { url, status, publishedAt: new Date() },
    });
  }

  if (platforms.includes('RENTEASE')) {
    await prisma.property.update({ where: { id: property.id }, data: { published: true } });
  }

  return prisma.listingPublication.findMany({
    where: { propertyId: property.id },
    orderBy: { publishedAt: 'desc' },
  });
}
