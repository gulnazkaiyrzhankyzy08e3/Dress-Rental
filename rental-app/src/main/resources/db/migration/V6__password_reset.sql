CREATE TABLE password_reset (
                                username VARCHAR(100) PRIMARY KEY
                                    REFERENCES users(username) ON DELETE CASCADE,
                                code_hash VARCHAR(255) NOT NULL,
                                expires_at TIMESTAMPTZ NOT NULL,
                                attempts INTEGER NOT NULL DEFAULT 0,
                                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);