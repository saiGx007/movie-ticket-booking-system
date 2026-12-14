CREATE TABLE bookings (
    id text PRIMARY KEY,
    user_id varchar(36) NOT NULL REFERENCES users,
    show_id text NOT NULL REFERENCES shows,
    status text NOT NULL DEFAULT 'HELD' CHECK (status IN ('HELD','CONFIRMED','EXPIRED','CANCELLED')),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    confirmed_at timestamptz,
    cancelled_at timestamptz,
    subtotal_paise bigint NOT NULL CHECK (subtotal_paise > 0),
    fee_paise bigint NOT NULL CHECK (fee_paise >= 0),
    gst_paise bigint NOT NULL CHECK (gst_paise >= 0),
    total_paise bigint NOT NULL CHECK (total_paise = subtotal_paise + fee_paise + gst_paise),
    UNIQUE (id, show_id)
);
CREATE INDEX booking_history ON bookings(user_id, created_at DESC);
CREATE INDEX due_holds ON bookings(expires_at) WHERE status = 'HELD';

-- History survives seat release. Only the current allocation points back to a booking.
CREATE TABLE booking_seats (
    booking_id text NOT NULL,
    show_id text NOT NULL,
    seat_id bigint NOT NULL,
    price_paise integer NOT NULL CHECK (price_paise > 0),
    PRIMARY KEY (booking_id, seat_id),
    FOREIGN KEY (booking_id, show_id) REFERENCES bookings(id, show_id),
    FOREIGN KEY (show_id, seat_id) REFERENCES show_seats(show_id, seat_id)
);
ALTER TABLE show_seats ADD COLUMN booking_id text,
    ADD FOREIGN KEY (booking_id, show_id) REFERENCES bookings(id, show_id),
    ADD FOREIGN KEY (booking_id, seat_id) REFERENCES booking_seats(booking_id, seat_id);
CREATE INDEX current_allocation ON show_seats(booking_id) WHERE booking_id IS NOT NULL;

CREATE TABLE payments (
    booking_id text PRIMARY KEY REFERENCES bookings,
    order_id text NOT NULL UNIQUE,
    key_id text NOT NULL,
    amount_paise bigint NOT NULL CHECK (amount_paise > 0),
    payment_id text UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    captured_at timestamptz
);
CREATE TABLE tickets (
    booking_id text PRIMARY KEY REFERENCES bookings,
    code text NOT NULL UNIQUE,
    issued_at timestamptz NOT NULL DEFAULT now(),
    invalidated_at timestamptz,
    last_validated_at timestamptz
);
CREATE TABLE refunds (
    booking_id text PRIMARY KEY REFERENCES payments,
    reason text NOT NULL,
    provider_id text UNIQUE,
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','REFUNDED','FAILED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE email_deliveries (
    booking_id text PRIMARY KEY REFERENCES bookings,
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT','FAILED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    claimed_at timestamptz,
    finished_at timestamptz
);
