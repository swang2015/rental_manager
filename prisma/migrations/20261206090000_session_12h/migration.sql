-- Enforce the 12-hour session limit for sessions created before the policy changed.
DELETE FROM "Session" WHERE "createdAt" < now() - interval '12 hours';

UPDATE "Session"
SET "expiresAt" = "createdAt" + interval '12 hours'
WHERE "expiresAt" > "createdAt" + interval '12 hours';
