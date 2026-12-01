-- New accounts default to US Eastern time.
ALTER TABLE "User" ALTER COLUMN "timezone" SET DEFAULT 'America/New_York';

-- Existing seeded/admin rows keep their stored value; new rows use the default.
UPDATE "User" SET "timezone" = 'America/New_York' WHERE "timezone" = 'UTC';
