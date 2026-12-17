-- POS Phase 1: persist a request fingerprint for safe checkout idempotency.
-- Existing rows remain NULL because their original request payloads are unavailable.
ALTER TABLE do_pos_checkouts
    ADD COLUMN request_hash VARCHAR(64);

ALTER TABLE do_pos_checkouts
    ADD CONSTRAINT ck_pos_checkout_request_hash
    CHECK (request_hash IS NULL OR request_hash ~ '^[0-9a-f]{64}$');
