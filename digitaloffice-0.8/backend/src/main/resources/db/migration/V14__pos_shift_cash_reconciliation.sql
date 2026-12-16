-- New POS checkout records are tied to the exact shift that processed them.
ALTER TABLE do_pos_checkouts ADD COLUMN shift_id BIGINT REFERENCES do_pos_shifts(id);
CREATE INDEX ix_pos_checkouts_shift ON do_pos_checkouts(shift_id);

-- closing_cash remains the actual counted cash; persist expected cash and variance separately.
ALTER TABLE do_pos_shifts
  ADD COLUMN expected_closing_cash NUMERIC(14,2),
  ADD COLUMN cash_variance NUMERIC(14,2);
