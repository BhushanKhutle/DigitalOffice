-- V8 (P0): partial credit notes, staff financial permission, stock override reason, barcode index.
-- Additive only: new columns with defaults, new indexes, and a backfill of the new columns.
-- Rollback: restore the backup taken by scripts/upgrade.sh before this migration ran.

-- ---------- Credit notes ----------
-- On TAX_INVOICE rows: credited_total = sum of grand totals of credit notes against it;
--                      credit_status  = NONE | PARTIAL | FULL (FULL only when every quantity is credited).
-- On CREDIT_NOTE rows: client_request_id = idempotency key from the browser (prevents double submit);
--                      credit_reason = why the credit note was issued.
ALTER TABLE do_invoices ADD COLUMN credited_total    NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE do_invoices ADD COLUMN credit_status     VARCHAR(10)   NOT NULL DEFAULT 'NONE';
ALTER TABLE do_invoices ADD COLUMN client_request_id VARCHAR(64);
ALTER TABLE do_invoices ADD COLUMN credit_reason     VARCHAR(500);
ALTER TABLE do_invoices ADD CONSTRAINT ck_invoices_credit_status CHECK (credit_status IN ('NONE', 'PARTIAL', 'FULL'));

CREATE UNIQUE INDEX uq_invoices_client_request
    ON do_invoices (business_id, client_request_id) WHERE client_request_id IS NOT NULL;
CREATE INDEX ix_invoices_original ON do_invoices (original_invoice_id) WHERE original_invoice_id IS NOT NULL;

-- Credit-note line -> the invoice line it credits (enables partial credits and "remaining qty").
ALTER TABLE do_invoice_items ADD COLUMN original_item_id BIGINT REFERENCES do_invoice_items (id);
CREATE INDEX ix_invoice_items_original ON do_invoice_items (original_item_id) WHERE original_item_id IS NOT NULL;

-- Backfill 1: credit notes made by 0.5.0 copied every line with the same line_no -> link them.
UPDATE do_invoice_items cni
SET original_item_id = oi.id
FROM do_invoices cn
JOIN do_invoice_items oi ON oi.invoice_id = cn.original_invoice_id
WHERE cni.invoice_id = cn.id
  AND cn.invoice_type = 'CREDIT_NOTE'
  AND cn.original_invoice_id IS NOT NULL
  AND oi.line_no = cni.line_no
  AND cni.original_item_id IS NULL;

-- Backfill 2: credited totals on the original invoices (active credit notes only).
UPDATE do_invoices inv
SET credited_total = s.total
FROM (SELECT original_invoice_id, SUM(grand_total) AS total
      FROM do_invoices
      WHERE invoice_type = 'CREDIT_NOTE' AND status = 'ISSUED' AND original_invoice_id IS NOT NULL
      GROUP BY original_invoice_id) s
WHERE inv.id = s.original_invoice_id;

-- Backfill 3: credit status. 0.5.0 only issued full credit notes, but an invoice could have been credited
-- more than once (bug); both cases are FULL. Over-credited invoices are logged for manual review.
UPDATE do_invoices SET credit_status = 'FULL'
WHERE invoice_type = 'TAX_INVOICE' AND credited_total > 0 AND credited_total >= grand_total;
UPDATE do_invoices SET credit_status = 'PARTIAL'
WHERE invoice_type = 'TAX_INVOICE' AND credited_total > 0 AND credited_total < grand_total;

INSERT INTO do_audit_logs (business_id, user_id, entity_type, entity_id, action, details)
SELECT business_id, NULL, 'INVOICE', id, 'OVER_CREDITED_REVIEW',
       jsonb_build_object('grandTotal', grand_total, 'creditedTotal', credited_total,
                          'note', 'More than one full credit note existed before V8; please review.')
FROM do_invoices
WHERE invoice_type = 'TAX_INVOICE' AND credited_total > grand_total;

-- ---------- Staff financial permission ----------
ALTER TABLE do_businesses ADD COLUMN staff_can_view_financials BOOLEAN NOT NULL DEFAULT FALSE;

-- ---------- Stock override ----------
ALTER TABLE do_stock_movements ADD COLUMN override_reason VARCHAR(500);

-- ---------- Performance ----------
CREATE INDEX ix_products_barcode ON do_products (business_id, barcode) WHERE barcode IS NOT NULL;
CREATE INDEX ix_invoices_unpaid ON do_invoices (business_id, payment_status) WHERE invoice_type = 'TAX_INVOICE';
