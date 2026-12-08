-- Only verified rentals with public showings enabled are listed and bookable.
ALTER TABLE "Property" ADD COLUMN "showingsEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Preserve existing public listings: verified rentals that already have slots
-- keep their public calendar open.
UPDATE "Property"
SET "showingsEnabled" = true
WHERE "verification" = 'VERIFIED'
  AND EXISTS (SELECT 1 FROM "ViewingSlot" WHERE "ViewingSlot"."propertyId" = "Property"."id");
