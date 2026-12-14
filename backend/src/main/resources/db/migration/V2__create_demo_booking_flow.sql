CREATE TABLE shows (
    id varchar(36) PRIMARY KEY,
    movie_id varchar(36) NOT NULL,
    city_id varchar(36) NOT NULL,
    theatre_id varchar(64) NOT NULL,
    title text NOT NULL,
    theatre text NOT NULL,
    area text NOT NULL,
    screen text NOT NULL,
    starts_at timestamptz NOT NULL,
    format varchar(64) NOT NULL,
    lang varchar(64) NOT NULL
);

CREATE TABLE bookings (
    id varchar(36) PRIMARY KEY,
    user_id varchar(36) NOT NULL REFERENCES users(id),
    show_id varchar(36) NOT NULL REFERENCES shows(id),
    status varchar(16) NOT NULL CHECK (status IN ('HELD', 'EXPIRED', 'CONFIRMED', 'CANCELLED')),
    expires_at timestamptz NOT NULL,
    subtotal_paise bigint NOT NULL CHECK (subtotal_paise >= 0),
    fee_paise bigint NOT NULL CHECK (fee_paise >= 0),
    gst_paise bigint NOT NULL CHECK (gst_paise >= 0),
    total_paise bigint NOT NULL CHECK (total_paise >= 0),
    email_status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (email_status IN ('PENDING', 'SENT', 'FAILED')),
    refund_status varchar(16) NOT NULL DEFAULT 'NONE' CHECK (refund_status IN ('NONE', 'PENDING', 'REFUNDED', 'FAILED')),
    ticket_code varchar(64) UNIQUE,
    payment_method varchar(16) CHECK (payment_method IN ('UPI', 'CARD')),
    transaction_id varchar(64) UNIQUE,
    refund_id varchar(64) UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ix_bookings_user_created ON bookings(user_id, created_at DESC);
CREATE INDEX ix_bookings_expiry ON bookings(show_id, status, expires_at);

CREATE TABLE booking_seats (
    booking_id varchar(36) NOT NULL REFERENCES bookings(id),
    seat_id varchar(8) NOT NULL,
    category varchar(16) NOT NULL CHECK (category IN ('classic', 'prime', 'recliner')),
    price_paise bigint NOT NULL CHECK (price_paise >= 0),
    PRIMARY KEY (booking_id, seat_id)
);

CREATE TABLE show_seats (
    id bigserial PRIMARY KEY,
    show_id varchar(36) NOT NULL REFERENCES shows(id),
    seat_id varchar(8) NOT NULL,
    category varchar(16) NOT NULL CHECK (category IN ('classic', 'prime', 'recliner')),
    price_paise bigint NOT NULL CHECK (price_paise >= 0),
    status varchar(16) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'HELD', 'BOOKED')),
    current_booking_id varchar(36) REFERENCES bookings(id),
    CONSTRAINT uq_show_seat UNIQUE (show_id, seat_id),
    CONSTRAINT ck_show_seat_booking CHECK (
        (status = 'AVAILABLE' AND current_booking_id IS NULL)
        OR (status IN ('HELD', 'BOOKED') AND current_booking_id IS NOT NULL)
    )
);

CREATE INDEX ix_show_seats_booking ON show_seats(current_booking_id);

CREATE TABLE payment_orders (
    id varchar(64) PRIMARY KEY,
    booking_id varchar(36) NOT NULL REFERENCES bookings(id),
    amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
    currency varchar(3) NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    status varchar(16) NOT NULL CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED')),
    payment_method varchar(16) CHECK (payment_method IN ('UPI', 'CARD')),
    outcome varchar(16) CHECK (outcome IN ('SUCCESS', 'FAILURE')),
    transaction_id varchar(64) UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ix_payment_orders_booking ON payment_orders(booking_id, created_at DESC);

INSERT INTO shows (id, movie_id, city_id, theatre_id, title, theatre, area, screen, starts_at, format, lang)
VALUES (
    'S101', 'M1', 'C1', 'aur-lp', 'Avengers: Doomsday', 'Aurora Cinemas', 'Lower Parel',
    'Screen 1', '2026-12-20T20:30:00+05:30', 'IMAX 3D', 'English'
);

INSERT INTO show_seats (show_id, seat_id, category, price_paise, status)
SELECT 'S101', seat_row || seat_number, category, price_paise, 'AVAILABLE'
FROM (VALUES
    ('A', 'classic', 24000, 18),
    ('B', 'classic', 24000, 18),
    ('C', 'classic', 24000, 18),
    ('D', 'prime', 38000, 18),
    ('E', 'prime', 38000, 18),
    ('F', 'prime', 38000, 18),
    ('G', 'prime', 38000, 18),
    ('H', 'prime', 38000, 18),
    ('J', 'recliner', 65000, 14)
) AS row_data(seat_row, category, price_paise, seat_count)
CROSS JOIN LATERAL generate_series(1, seat_count) AS seat(seat_number);
