-- Retire legacy manager privileges without deleting customer or rental records.
UPDATE users SET enabled = false WHERE username IN (
 SELECT username FROM authorities WHERE authority = 'ROLE_MANAGER'
) AND username NOT IN (
 SELECT username FROM authorities WHERE authority IN ('ROLE_STAFF','ROLE_CUSTOMER')
);
DELETE FROM authorities WHERE authority = 'ROLE_MANAGER';
ALTER TABLE authorities DROP CONSTRAINT IF EXISTS chk_authority;
ALTER TABLE authorities ADD CONSTRAINT chk_authority CHECK (authority IN ('ROLE_CUSTOMER','ROLE_STAFF'));
