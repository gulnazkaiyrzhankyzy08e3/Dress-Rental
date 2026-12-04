CREATE TABLE IF NOT EXISTS customer_profile (
                                                username VARCHAR(100) PRIMARY KEY
    REFERENCES users(username),

    full_name TEXT NOT NULL,

    phone TEXT NOT NULL
    );

CREATE TABLE IF NOT EXISTS customer_booking (
                                                rental_id UUID PRIMARY KEY
                                                REFERENCES rental(id),

    username VARCHAR(100) NOT NULL
    REFERENCES users(username),

    dress_id INTEGER NOT NULL,

    size TEXT NOT NULL,

    pickup DATE NOT NULL,

    due DATE NOT NULL,

    return_requested BOOLEAN NOT NULL DEFAULT FALSE,

    CHECK (due >= pickup),

    CHECK (dress_id BETWEEN 1 AND 15)
    );

CREATE INDEX IF NOT EXISTS customer_booking_owner
    ON customer_booking(username);