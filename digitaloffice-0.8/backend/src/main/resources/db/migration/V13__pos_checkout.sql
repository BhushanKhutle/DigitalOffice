-- Idempotency ledger for the POS checkout orchestration endpoint.
CREATE TABLE do_pos_checkouts (
  id BIGSERIAL PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES do_businesses(id) ON DELETE CASCADE,
  request_key VARCHAR(64) NOT NULL,
  invoice_id BIGINT NOT NULL REFERENCES do_invoices(id),
  created_by BIGINT REFERENCES do_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_pos_checkout_request UNIQUE (business_id, request_key),
  CONSTRAINT uq_pos_checkout_invoice UNIQUE (invoice_id)
);
CREATE INDEX ix_pos_checkouts_business_created ON do_pos_checkouts(business_id, created_at DESC);
