-- Cancelled appointments keep their history but must not block rebooking.
DROP INDEX "ViewingAppointment_slotId_key";

CREATE INDEX "ViewingAppointment_slotId_idx" ON "ViewingAppointment"("slotId");
