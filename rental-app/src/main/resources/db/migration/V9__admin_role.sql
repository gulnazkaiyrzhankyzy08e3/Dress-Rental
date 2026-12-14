ALTER TABLE authorities
DROP CONSTRAINT IF EXISTS chk_authority;

ALTER TABLE authorities
    ADD CONSTRAINT chk_authority
        CHECK (
            authority IN (
                          'ROLE_CUSTOMER',
                          'ROLE_STAFF',
                          'ROLE_ADMIN'
                )
            );