-- V11: reverse a wrongly recorded payment (P1.1). Additive only: nullable columns, no data changes.
-- A payment is never deleted: reversed_at marks it as cancelled, with who and why; document totals are recalculated.
ALTER TABLE do_invoice_payments
    ADD COLUMN reversed_at     TIMESTAMPTZ,
    ADD COLUMN reversed_by     BIGINT REFERENCES do_users (id),
    ADD COLUMN reversal_reason VARCHAR(500);

ALTER TABLE do_supplier_payments
    ADD COLUMN created_by      BIGINT REFERENCES do_users (id),
    ADD COLUMN reversed_at     TIMESTAMPTZ,
    ADD COLUMN reversed_by     BIGINT REFERENCES do_users (id),
    ADD COLUMN reversal_reason VARCHAR(500);

ALTER TABLE do_salary_payments
    ADD COLUMN created_by      BIGINT REFERENCES do_users (id),
    ADD COLUMN reversed_at     TIMESTAMPTZ,
    ADD COLUMN reversed_by     BIGINT REFERENCES do_users (id),
    ADD COLUMN reversal_reason VARCHAR(500);

CREATE INDEX IF NOT EXISTS ix_supplier_payments_purchase ON do_supplier_payments (purchase_id);
