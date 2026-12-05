-- CreateEnum
CREATE TYPE "PropertyVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- AlterTable
ALTER TABLE "Property" ADD COLUMN "verification" "PropertyVerificationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "verifiedAt" TIMESTAMP(3),
ADD COLUMN "verifiedByUserId" TEXT,
ADD COLUMN "rejectionReason" TEXT;

-- Existing properties were already in use, so keep them active.
UPDATE "Property" SET "verification" = 'VERIFIED', "verifiedAt" = CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "Property_ownerUserId_verification_idx" ON "Property"("ownerUserId", "verification");
