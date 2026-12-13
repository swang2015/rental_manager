-- Internal unit calendar events. Events remove public showing slots in their range.
CREATE TABLE "UnitEvent" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "unitId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UnitEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UnitEvent_ownerUserId_startsAt_idx" ON "UnitEvent"("ownerUserId", "startsAt");
CREATE INDEX "UnitEvent_propertyId_startsAt_idx" ON "UnitEvent"("propertyId", "startsAt");
CREATE INDEX "UnitEvent_unitId_startsAt_idx" ON "UnitEvent"("unitId", "startsAt");

ALTER TABLE "UnitEvent" ADD CONSTRAINT "UnitEvent_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UnitEvent" ADD CONSTRAINT "UnitEvent_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UnitEvent" ADD CONSTRAINT "UnitEvent_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
