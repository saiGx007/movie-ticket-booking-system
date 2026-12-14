CREATE TABLE users (
    id varchar(36) PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL CONSTRAINT uq_users_email UNIQUE,
    password_hash varchar(60) NOT NULL,
    role varchar(32) NOT NULL DEFAULT 'USER',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
