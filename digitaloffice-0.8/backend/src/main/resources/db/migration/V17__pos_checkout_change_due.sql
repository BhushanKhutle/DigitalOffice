-- Stage 1: retain the original change returned by a successful POS checkout.
-- Nullable for historical rows because their original cash change cannot be reconstructed safely.
ALTER TABLE do_pos_checkouts
    ADD COLUMN change_due NUMERIC(19, 2);

ALTER TABLE do_pos_checkouts
    ADD CONSTRAINT ck_pos_checkout_change_due
    CHECK (change_due IS NULL OR change_due >= 0);
