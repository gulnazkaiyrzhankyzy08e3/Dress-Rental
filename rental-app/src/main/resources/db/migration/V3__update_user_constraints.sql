ALTER TABLE authorities
    RENAME CONSTRAINT unique_user_authority TO uq_authorities;

ALTER TABLE authorities
    ADD CONSTRAINT chk_authority
        CHECK (authority IN ('ROLE_STAFF', 'ROLE_MANAGER'));