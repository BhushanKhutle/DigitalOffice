-- POS foundations: terminals and cashier shifts. Checkout/payment tables follow in a later milestone.
CREATE TABLE do_pos_terminals (
 id BIGSERIAL PRIMARY KEY, business_id BIGINT NOT NULL REFERENCES do_businesses(id) ON DELETE CASCADE,
 terminal_code VARCHAR(40) NOT NULL, name VARCHAR(100) NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT uq_pos_terminal_code UNIQUE (business_id, terminal_code)
);
CREATE INDEX ix_pos_terminals_business ON do_pos_terminals(business_id, active);
CREATE TABLE do_pos_shifts (
 id BIGSERIAL PRIMARY KEY, business_id BIGINT NOT NULL REFERENCES do_businesses(id) ON DELETE CASCADE,
 terminal_id BIGINT NOT NULL REFERENCES do_pos_terminals(id), opened_by BIGINT NOT NULL REFERENCES do_users(id),
 opened_at TIMESTAMPTZ NOT NULL DEFAULT now(), opening_cash NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK(opening_cash >= 0),
 status VARCHAR(12) NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','CLOSED')),
 closed_by BIGINT REFERENCES do_users(id), closed_at TIMESTAMPTZ,
 closing_cash NUMERIC(14,2) CHECK(closing_cash IS NULL OR closing_cash >= 0), notes VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT ck_pos_shift_close_fields CHECK ((status='OPEN' AND closed_at IS NULL AND closing_cash IS NULL) OR (status='CLOSED' AND closed_at IS NOT NULL AND closing_cash IS NOT NULL))
);
CREATE UNIQUE INDEX uq_pos_one_open_shift_per_terminal ON do_pos_shifts(business_id, terminal_id) WHERE status='OPEN';
CREATE INDEX ix_pos_shifts_business_opened ON do_pos_shifts(business_id, opened_at DESC);
