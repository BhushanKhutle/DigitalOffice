-- V6: line discounts are entered as a percentage. The rupee amount is still stored in "discount"
-- (used for taxable value and GST); discount_percent records what the user entered, for printing.
-- Existing rows keep discount_percent NULL and continue to show their rupee discount.
ALTER TABLE do_invoice_items   ADD COLUMN discount_percent NUMERIC(5,2);
ALTER TABLE do_quotation_items ADD COLUMN discount_percent NUMERIC(5,2);
ALTER TABLE do_purchase_items  ADD COLUMN discount_percent NUMERIC(5,2);
ALTER TABLE do_purchase_items  ADD COLUMN discount NUMERIC(14,2) NOT NULL DEFAULT 0;
