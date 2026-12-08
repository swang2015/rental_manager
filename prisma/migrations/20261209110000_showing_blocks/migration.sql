-- Blocked periods when a property cannot host showings.
CREATE TABLE "ShowingBlock" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShowingBlock_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ShowingBlock_ownerUserId_startsAt_idx" ON "ShowingBlock"("ownerUserId", "startsAt");
CREATE INDEX "ShowingBlock_propertyId_startsAt_idx" ON "ShowingBlock"("propertyId", "startsAt");

ALTER TABLE "ShowingBlock" ADD CONSTRAINT "ShowingBlock_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShowingBlock" ADD CONSTRAINT "ShowingBlock_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
