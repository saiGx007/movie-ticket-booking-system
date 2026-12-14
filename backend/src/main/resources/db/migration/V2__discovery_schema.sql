CREATE TABLE cities (
    id text PRIMARY KEY,
    name text NOT NULL UNIQUE
);

CREATE TABLE movies (
    id text PRIMARY KEY,
    title text NOT NULL,
    cert text NOT NULL,
    lang text NOT NULL,
    genres text[] NOT NULL,
    poster text,
    likes text NOT NULL
);

CREATE TABLE theatres (
    id text PRIMARY KEY,
    city_id text NOT NULL REFERENCES cities,
    name text NOT NULL,
    area text NOT NULL,
    UNIQUE (city_id, name, area)
);

CREATE TABLE screens (
    id text PRIMARY KEY,
    theatre_id text NOT NULL REFERENCES theatres,
    name text NOT NULL,
    UNIQUE (theatre_id, name)
);

CREATE TABLE shows (
    id text PRIMARY KEY,
    screen_id text NOT NULL REFERENCES screens,
    movie_id text NOT NULL REFERENCES movies,
    starts_at timestamptz NOT NULL,
    format text NOT NULL,
    lang text NOT NULL,
    UNIQUE (screen_id, starts_at),
    UNIQUE (id, screen_id)
);
CREATE INDEX shows_movie_time ON shows (movie_id, starts_at, screen_id);

CREATE TABLE seats (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    screen_id text NOT NULL REFERENCES screens,
    label text NOT NULL,
    row_name text NOT NULL,
    seat_number integer NOT NULL,
    block_number integer NOT NULL CHECK (block_number BETWEEN 1 AND 3),
    category text NOT NULL CHECK (category IN ('classic','prime','recliner')),
    price_paise integer NOT NULL CHECK (price_paise >= 0),
    UNIQUE (screen_id, label),
    UNIQUE (screen_id, row_name, seat_number),
    UNIQUE (id, screen_id)
);

-- Both references must point into the same auditorium.
CREATE TABLE show_seats (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    show_id text NOT NULL,
    screen_id text NOT NULL,
    seat_id bigint NOT NULL,
    status text NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','HELD','BOOKED')),
    FOREIGN KEY (show_id, screen_id) REFERENCES shows (id, screen_id),
    FOREIGN KEY (seat_id, screen_id) REFERENCES seats (id, screen_id),
    UNIQUE (show_id, seat_id)
);
CREATE INDEX show_seats_seat ON show_seats (seat_id);
