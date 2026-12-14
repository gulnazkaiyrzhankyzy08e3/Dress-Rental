ALTER TABLE public.authorities
DROP CONSTRAINT IF EXISTS chk_authority;

ALTER TABLE public.authorities
    ADD CONSTRAINT chk_authority
        CHECK (
            authority IN (
                          'ROLE_STAFF',
                          'ROLE_MANAGER',
                          'ROLE_CUSTOMER'
                )
            );