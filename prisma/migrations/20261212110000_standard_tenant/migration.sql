-- Tenant access is now implicit for every verified account. Remove the legacy
-- TENANT role so it no longer appears in role management.
DELETE FROM "UserRole" WHERE "role" = 'TENANT';
