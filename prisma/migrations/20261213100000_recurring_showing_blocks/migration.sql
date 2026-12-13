-- Recurring blocked showing time. Each occurrence is stored as its own row and
-- shares a seriesId so the whole series can be removed.
ALTER TABLE "ShowingBlock" ADD COLUMN "recurrence" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "ShowingBlock" ADD COLUMN "seriesId" TEXT;

CREATE INDEX "ShowingBlock_seriesId_idx" ON "ShowingBlock"("seriesId");
