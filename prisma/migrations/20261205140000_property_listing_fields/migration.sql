ALTER TABLE "Property"
ADD COLUMN "bedrooms" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "bathrooms" DOUBLE PRECISION NOT NULL DEFAULT 1,
ADD COLUMN "rentAmountCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "petsAllowed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "videoUrl" TEXT;

-- Backfill from the first unit of each property.
UPDATE "Property" p
SET "bedrooms" = u."bedrooms",
    "bathrooms" = u."bathrooms",
    "rentAmountCents" = u."rentAmountCents"
FROM (
  SELECT DISTINCT ON ("propertyId") "propertyId", "bedrooms", "bathrooms", "rentAmountCents"
  FROM "Unit"
  ORDER BY "propertyId", "createdAt"
) u
WHERE u."propertyId" = p."id";
