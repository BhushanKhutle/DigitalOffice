-- V9: user ID + password sign-in, email verification and password reset.
-- Additive only: new nullable/defaulted columns, one new table, indexes. No existing value is changed except
-- that users who already signed in with Google get email_verified_at (Google had verified their email).

-- Password identities reuse do_auth_identities: provider = 'PASSWORD', provider_subject = lower-case user ID.
-- The existing unique constraint uq_identity (provider, provider_subject) makes user IDs unique.
ALTER TABLE do_auth_identities
    ADD COLUMN password_hash        VARCHAR(100),               -- BCrypt; NULL = password disabled
    ADD COLUMN failed_attempts      INTEGER     NOT NULL DEFAULT 0,
    ADD COLUMN locked_until         TIMESTAMPTZ,
    ADD COLUMN must_change_password BOOLEAN     NOT NULL DEFAULT FALSE,
    ADD COLUMN password_changed_at  TIMESTAMPTZ;

CREATE INDEX ix_identities_user_provider ON do_auth_identities (user_id, provider);

-- token_version: every session token carries it; increasing it signs the user out everywhere
-- (password change / reset). Existing tokens have no version claim and count as 0, so nobody is logged out.
-- managed_by_business_id: account created by a business owner/admin (user ID + temporary password). Only that
-- business may reset its password; self-registered and Google accounts (NULL) are managed by their owner only.
ALTER TABLE do_users
    ADD COLUMN token_version          INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN email_verified_at      TIMESTAMPTZ,
    ADD COLUMN managed_by_business_id BIGINT REFERENCES do_businesses (id);

-- One-time links sent by email. Only the SHA-256 of the token is stored; the token itself exists only in the email.
CREATE TABLE do_email_tokens (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT       NOT NULL REFERENCES do_users (id) ON DELETE CASCADE,
    purpose     VARCHAR(20)  NOT NULL,
    token_hash  VARCHAR(64)  NOT NULL UNIQUE,
    email       VARCHAR(320) NOT NULL,          -- the address the link was sent to
    expires_at  TIMESTAMPTZ  NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_email_token_purpose CHECK (purpose IN ('VERIFY_EMAIL', 'RESET_PASSWORD'))
);
CREATE INDEX ix_email_tokens_user ON do_email_tokens (user_id, purpose, created_at);

-- Existing Google users: Google already verified their email address.
UPDATE do_users u SET email_verified_at = now()
WHERE u.email_verified_at IS NULL
  AND EXISTS (SELECT 1 FROM do_auth_identities i WHERE i.user_id = u.id AND i.provider = 'GOOGLE');
