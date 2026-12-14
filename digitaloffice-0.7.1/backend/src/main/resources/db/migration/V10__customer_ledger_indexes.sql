-- V10: customer ledger / statement. Indexes only (no new columns, tables or data changes).
CREATE INDEX IF NOT EXISTS ix_invoices_customer ON do_invoices (business_id, customer_id, invoice_date);
CREATE INDEX IF NOT EXISTS ix_invoice_payments_invoice ON do_invoice_payments (invoice_id, paid_on);
