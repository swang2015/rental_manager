-- CreateTable
CREATE TABLE "ApplicantProfileDocument" (
    "id" TEXT NOT NULL,
    "applicantProfileId" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicantProfileDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApplicantProfileDocument_applicantProfileId_kind_key" ON "ApplicantProfileDocument"("applicantProfileId", "kind");

-- CreateIndex
CREATE INDEX "ApplicantProfileDocument_applicantProfileId_idx" ON "ApplicantProfileDocument"("applicantProfileId");

-- AddForeignKey
ALTER TABLE "ApplicantProfileDocument" ADD CONSTRAINT "ApplicantProfileDocument_applicantProfileId_fkey" FOREIGN KEY ("applicantProfileId") REFERENCES "ApplicantProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
