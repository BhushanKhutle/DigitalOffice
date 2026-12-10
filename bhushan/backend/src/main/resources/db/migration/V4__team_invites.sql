-- V4: team invitations. A pending invite is accepted automatically when a user
-- with the same email signs in (Google verified email, or dev login in development).
CREATE TABLE do_business_invites (
    id          BIGSERIAL PRIMARY KEY,
    business_id BIGINT       NOT NULL REFERENCES do_businesses (id) ON DELETE CASCADE,
    email       VARCHAR(320) NOT NULL,
    role        VARCHAR(20)  NOT NULL,                 -- OWNER, ADMIN, STAFF
    invited_by  BIGINT REFERENCES do_users (id),
    status      VARCHAR(20)  NOT NULL DEFAULT 'PENDING', -- PENDING, ACCEPTED, REVOKED
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_invite_pending ON do_business_invites (business_id, lower(email)) WHERE status = 'PENDING';
CREATE INDEX ix_invites_email ON do_business_invites (lower(email)) WHERE status = 'PENDING';
CREATE INDEX ix_users_email ON do_users (lower(email));
