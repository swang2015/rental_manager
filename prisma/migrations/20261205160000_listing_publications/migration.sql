-- CreateTable
CREATE TABLE "ListingPublication" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingPublication_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ListingPublication_propertyId_platform_key" ON "ListingPublication"("propertyId", "platform");
CREATE INDEX "ListingPublication_ownerUserId_publishedAt_idx" ON "ListingPublication"("ownerUserId", "publishedAt");

ALTER TABLE "ListingPublication" ADD CONSTRAINT "ListingPublication_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
