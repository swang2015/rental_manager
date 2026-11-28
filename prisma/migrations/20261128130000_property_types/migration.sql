-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('RENTAL', 'RESIDENCE');

-- AlterTable
ALTER TABLE "Property" ADD COLUMN "type" "PropertyType" NOT NULL DEFAULT 'RENTAL';

-- Maintenance requests now hang off a property; unit/tenant stay for rentals.
ALTER TABLE "MaintenanceRequest" ADD COLUMN "propertyId" TEXT;

UPDATE "MaintenanceRequest"
SET "propertyId" = "Unit"."propertyId"
FROM "Unit"
WHERE "MaintenanceRequest"."unitId" = "Unit"."id";

ALTER TABLE "MaintenanceRequest" ALTER COLUMN "propertyId" SET NOT NULL;
ALTER TABLE "MaintenanceRequest" ALTER COLUMN "unitId" DROP NOT NULL;
ALTER TABLE "MaintenanceRequest" ALTER COLUMN "tenantId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "MaintenanceRequest_ownerUserId_propertyId_idx" ON "MaintenanceRequest"("ownerUserId", "propertyId");

-- CreateIndex
CREATE INDEX "Property_ownerUserId_type_idx" ON "Property"("ownerUserId", "type");

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
